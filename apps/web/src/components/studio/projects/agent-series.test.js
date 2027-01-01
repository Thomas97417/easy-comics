import { expect, mock, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { proposeSeries } from "@my-better-t-app/backend/agent/story-series";
import { proposeBoard } from "@my-better-t-app/backend/agent/story-edits";
import { proposeReferences } from "@my-better-t-app/backend/agent/story-references";
import { draftStorageKey, readDraft, writeDraft } from "@/lib/comic/storage";
import { createChapterDraft } from "@/lib/comic/story/chapter-drafts";
import { seriesDrafts } from "@/lib/comic/story/series-drafts";
import { emptyPlan } from "@/lib/comic/story/plan";
import { blankComic } from "@/lib/comic/webtoon";
import { mockSeries, mount, project, queryResult, setupProjectTabs } from "./project-tabs-test-utils";
import { openBoard } from "../script/board-test-utils";
import { openView } from "../views/view-test-utils";

setupProjectTabs();

async function family(target) {
  const members = ["L’admission", "Chapitre 2 · Le casier 17"].map((title, index) => ({
    title, number: index + 1, draftKey: crypto.randomUUID(),
  }));
  const [first, second] = members;
  const story = { ...emptyPlan, summary: "Le secret du lycée" };
  const comic = { ...blankComic(true), title: first.title, seriesPlot: story, scenario: "La rentrée" };
  const keys = members.map(m => draftStorageKey(m.draftKey));
  const read = () => Promise.all(keys.map(readDraft));
  await writeDraft(keys[0], { draftKey: first.draftKey, comic });
  await createChapterDraft({ ownerId: "creator", draftKey: first.draftKey }, first, comic,
    { ...second, title: "Le casier 17", source: 1, action: "auto" }, { ...emptyPlan, summary: "Le lendemain" }, story);
  const proposal = await proposeSeries("Les Éveillés", true, 2, members, story, target);
  const series = { _id: "school", title: proposal.title, webtoon: true, chapterCount: target?.chapterCount ?? 0,
    draftNumbers: target ? [] : members, plotRevision: 1, plot: target ? { ...emptyPlan, summary: target.summary } : story };
  return { proposal, series, keys, read, first, second };
}

async function setup({ additional = [], resume = false, target } = {}) {
  const drafts = await family(target);
  const { proposal, series, first, second } = drafts;
  const destination = queryResult(series);
  const group = resume ? { proposal: { ...proposal, createdId: series._id }, outcome: "applied" } : { proposal };
  const turn = {
    _id: "turn", requestId: "request", status: "answered", settings: defaultOptions, text: "Regroupe les chapitres.",
    plan: JSON.stringify({ message: "Vérifie la série.", commands: [] }),
    storyProposals: [group, ...additional], attachments: [], outputs: [], spent: 0, costKnown: true,
  };
  const messages = queryResult({ page: [turn], isDone: true, continueCursor: "" });
  const queries = {
    "agent/studio:conversations": queryResult([{ title: "La suite", lastSelected: true }]),
    "agent/studio:get": queryResult({
      supportsStoryEditing: true, supportsChapterTargets: true, supportsSeriesCreation: true, supportsSeriesAttachment: true,
      settings: defaultOptions, cards: [], memory: [],
    }),
    "agent/studio:messages": messages,
    "agent/keys:connection": queryResult({ connected: true }),
    "auth:getCurrentUser": queryResult({ _id: "creator" }),
    ...(target && { "comicSeries:getMine": destination }),
  };
  const decide = mock(async args => {
    const scopes = [args.scope].flat();
    const createdId = args.apply && args.scope === "collection" ? series._id : undefined;
    if (createdId && target) destination.resolve({ ...series, draftNumbers: proposal.members.map(m =>
      ({ draftKey: m.draftKey, number: m.number + args.series.after })) });
    turn.storyProposals = turn.storyProposals.map(entry => scopes.includes(entry.proposal.scope) ? {
      proposal: createdId && !target ? { ...entry.proposal, createdId } : entry.proposal, outcome: args.apply ? "applied" : "dismissed",
    } : entry);
    messages.resolve({ page: [{ ...turn }], isDone: true, continueCursor: "" });
    return createdId;
  });
  const sent = mock(async () => "turn");
  const mutation = async (ref, args) => {
    if (getFunctionName(ref) === "agent/storyReview:decide") return decide(args);
    if (getFunctionName(ref) === "agent/turns:send") return sent(args);
  };
  const studio = await mount(project, "/atelier?brouillon=" + first.draftKey + "&webtoon=true", first.title,
    { series, queries, mutation });
  const { dialog } = await openBoard(studio);
  fireEvent.click(await dialog.findByRole("button", { name: "Chapitre suivant" }));
  await studio.selected(second.title);
  await waitFor(() => expect(studio.ui.getByRole("button", { name: "Choisir un chapitre" }).textContent).toContain("Ch. 2"));
  await openView(studio.ui, "Agent IA");
  const label = target ? "Rattacher à une série" : "Créer une série";
  const region = within(await studio.ui.findByRole("region", { name: "Proposition · " + label }));
  return { ...drafts, ...studio, region, decide, sent, destination };
}

test("le raccourci prépare la demande et seuls les chapitres liés sont proposés au serveur après envoi", async () => {
  const { ui, button, sent, decide, proposal } = await setup();
  fireEvent.mouseDown(button("Exemples de demande"), { button: 0 });
  expect(await ui.findByRole("menuitem", { name: "Retrouver ma série" })).toBeTruthy();
  fireEvent.click(await ui.findByRole("menuitem", { name: "Regrouper en série" }));
  const input = ui.getByRole("textbox", { name: "Message à l’agent" });
  expect(input.value).toContain("tous les chapitres liés");
  expect(input.value).toContain("Cherche dans mes séries");
  expect(sent).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(button("Envoyer")));
  await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
  expect(sent.mock.calls[0][0].workspace.chapters.members).toEqual(proposal.members);
  expect(sent.mock.calls[0][0].workspace.chapters.attach).toBe(true);
  expect(decide).not.toHaveBeenCalled();
});

const existing = { id: "school", title: "Les Éveillés", chapterCount: 2, revision: 1, after: 2,
  summary: "Le secret de la série existante", conflicts: [], overLimit: false };

test("le rattachement propose les numéros disponibles, conserve les titres et ouvre la série existante", async () => {
  const { ui, region, decide, read, series } = await setup({ target: existing });
  const accept = region.getByRole("button", { name: "Rattacher les 2 chapitres" });
  await waitFor(() => expect(accept.disabled).toBe(false));
  expect(region.getByText(existing.summary)).toBeTruthy();
  expect(region.getByText(/Chapitre 1 → 3/)).toBeTruthy();
  expect(region.getByText(/Chapitre 2 → 4/)).toBeTruthy();
  expect(region.queryByRole("button", { name: "Créer et rattacher" })).toBeNull();
  expect(decide).not.toHaveBeenCalled();
  const before = await read();
  fireEvent.click(accept);
  await waitFor(async () => expect((await read()).map(d => d.comic.targetSeries)).toEqual(["school", "school"]));
  expect(decide.mock.calls[0][0]).toMatchObject({ scope: "collection", series: { targetId: "school", after: 2 }, apply: true });
  (await read()).forEach((d, i) => expect(d.comic).toEqual({ ...before[i].comic, targetSeries: series._id }));
  fireEvent.click(await region.findByRole("button", { name: "Ouvrir la série dans Trame" }));
  await waitFor(() => expect(ui.getByRole("button", { name: "Choisir un chapitre" }).textContent).toBe("Ch. 4 · Le casier 17"));
});

test("les numéros réservés uniquement sur cet appareil sont visibles et une série renommée bloque la validation", async () => {
  const local = { number: 5, draftKey: crypto.randomUUID(), title: "Un autre brouillon" };
  await createChapterDraft({ ownerId: "creator", seriesId: "school", draftKey: "root" },
    { number: 1, draftKey: "root", title: "Premier" }, blankComic(true), local, emptyPlan, emptyPlan);
  const { region, decide, destination, series } = await setup({ target: existing });
  const accept = region.getByRole("button", { name: "Rattacher les 2 chapitres" });
  expect(await region.findByText(/Chapitre 1 → 6/)).toBeTruthy();
  expect(accept.disabled).toBe(false);
  await act(async () => destination.resolve({ ...series, title: "Autre nom" }));
  await waitFor(() => expect(accept.disabled).toBe(true));
  expect(decide).not.toHaveBeenCalled();
});

test("les fiches en conflit sont signalées et le rattachement peut être écarté", async () => {
  const { region, read } = await setup({ target: { ...existing, conflicts: ["Inès"] } });
  expect(region.getByText(/Inès/)).toBeTruthy();
  expect(region.getByRole("button", { name: "Rattacher les 2 chapitres" }).disabled).toBe(true);
  fireEvent.click(region.getByRole("button", { name: "Écarter" }));
  await region.findByText("Écartée");
  expect((await read()).every(d => !d.comic.targetSeries)).toBe(true);
});

test("Tout accepter ne peut pas valider la création de série à la place de l’auteur", async () => {
  const chapter = await proposeBoard({ ...emptyPlan, summary: "Le lendemain" }, { scope: "chapter", summary: "Le secret", threads: [], nodes: [], links: [] }, { pages: [] });
  const cards = proposeReferences({ cards: [] }, [{ kind: "character", number: 0, name: "Inès", description: "Élève" }]);
  const { button, decide, region, read } = await setup({ additional: [{ proposal: chapter }, { proposal: cards }] });
  expect(region.getByRole("button", { name: "Créer et rattacher" }).disabled).toBe(true);
  fireEvent.click(button("Tout accepter"));
  await waitFor(() => expect(region.getByRole("button", { name: "Créer et rattacher" }).disabled).toBe(false));
  expect(decide).toHaveBeenCalledTimes(1);
  expect(decide.mock.calls[0][0].scope).toEqual(["chapter", "references"]);
  expect((await read()).every(d => !d.comic.targetSeries)).toBe(true);
});

test("un clic explicite rattache les deux brouillons, préserve leurs scénarios et les flèches dans les onglets ouverts", async () => {
  const { ui, decide, series, region, read, first, second, selected } = await setup();
  const before = await read();
  expect(region.getByText(first.title)).toBeTruthy();
  expect(region.getByText(second.title)).toBeTruthy();
  expect(region.getByText(/Rien ne sera publié/)).toBeTruthy();
  expect(decide).not.toHaveBeenCalled();
  expect(before.every(item => !item.comic.targetSeries)).toBe(true);
  fireEvent.click(region.getByRole("button", { name: "Créer et rattacher" }));
  await waitFor(async () => expect((await read()).map(d => d.comic.targetSeries)).toEqual(["school", "school"]));
  expect(decide).toHaveBeenCalledTimes(1);
  expect(decide.mock.calls[0][0]).toMatchObject({ scope: "collection", series: { title: series.title }, apply: true });
  const after = await read();
  after.forEach((d, i) => expect(d.comic).toEqual({ ...before[i].comic, targetSeries: series._id }));
  fireEvent.click(await region.findByRole("button", { name: "Ouvrir la série dans Trame" }));
  const button = name => ui.getByRole("button", { name });
  await waitFor(() => expect(button("Choisir un chapitre").textContent).toBe("Ch. 2 · Le casier 17"));
  await waitFor(() => expect(button("Chapitre précédent").disabled).toBe(false));
  fireEvent.click(button("Chapitre précédent"));
  await selected(first.title);
  await waitFor(() => expect(button("Choisir un chapitre").textContent).toBe("Ch. 1 · L’admission"));
  expect(ui.queryByRole("button", { name: "Rattacher à une série" })).toBeNull();
  await waitFor(() => expect(button("Chapitre suivant").disabled).toBe(false));
  fireEvent.click(button("Chapitre suivant"));
  await selected(second.title);
  expect((await read()).map(d => d.comic.targetSeries)).toEqual(["school", "school"]);
});

test("une proposition écartée ne rattache aucun chapitre", async () => {
  const { region, decide, read } = await setup();
  fireEvent.click(region.getByRole("button", { name: "Écarter" }));
  await region.findByText("Écartée");
  expect(decide.mock.calls[0][0]).toMatchObject({ scope: "collection", apply: false });
  expect((await read()).every(d => !d.comic.targetSeries)).toBe(true);
});

test("renommer un brouillon désactive la validation et la transaction locale ne rattache rien en cas de conflit", async () => {
  const { region, read, keys, decide, proposal } = await setup();
  const [first] = await read();
  await act(async () => writeDraft(keys[0], { ...first, comic: { ...first.comic, title: "La rentrée" } }));
  await waitFor(() => expect(region.getByRole("button", { name: "Créer et rattacher" }).disabled).toBe(true));
  expect(decide).not.toHaveBeenCalled();
  await expect(seriesDrafts("creator", proposal, "school")).rejects.toThrow("brouillons");
  expect((await read()).every(d => !d.comic.targetSeries)).toBe(true);
});

test("la reprise d’une validation déjà enregistrée termine le rattachement local", async () => {
  const { region, read } = await setup({ resume: true });
  fireEvent.click(await region.findByRole("button", { name: "Terminer le rattachement local" }));
  await waitFor(async () => expect((await read()).map(d => d.comic.targetSeries)).toEqual(["school", "school"]));
});

test("un projet enregistré déjà ouvert reprend le numéro et la révision confirmés sur le compte", async () => {
  await mockSeries([project]);
  const saved = queryResult(project);
  const series = { _id: "school", title: "Les Éveillés", chapterCount: 0, plotRevision: 1, plot: emptyPlan,
    draftNumbers: [{ number: 2, draftKey: project.draftKey }] };
  const studio = await mount(project, "/atelier?projet=" + project._id, project.title,
    { series, queries: { "comicProjects:getMine": saved } });
  const { dialog } = await openBoard(studio);
  const key = "cloud:" + project._id;
  await waitFor(async () => expect((await readDraft(key))?.cloud?.clean).toBe(true));
  const before = await readDraft(key);
  await act(async () => saved.resolve({ ...project, revision: 2, archiveRevision: 1, targetSeries: series._id }));
  await waitFor(() => expect(dialog.getByRole("button", { name: "Choisir un chapitre" }).textContent).toBe("Ch. 2 · Le rivage"));
  await waitFor(async () => expect(await readDraft(key)).toMatchObject({
    cloud: { revision: 2, clean: true }, comic: { ...before.comic, targetSeries: series._id },
  }));
});
