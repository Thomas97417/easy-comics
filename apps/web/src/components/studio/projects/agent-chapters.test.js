import { expect, mock, test } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react/pure";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { proposeBoard } from "@my-better-t-app/backend/agent/story-edits";
import { emptyPlan } from "@/lib/comic/story/plan";
import { createChapterDraft, readChapterLinks } from "@/lib/comic/story/chapter-drafts";
import { draftStorageKey, readDraft, writeDraft } from "@/lib/comic/storage";
import { blankComic } from "@/lib/comic/webtoon";
import { chapters, mockSeries, mount, queryResult, series, setupProjectTabs } from "./project-tabs-test-utils";
import { openView, viewTabs } from "../views/view-test-utils";

setupProjectTabs();

async function offer(number, action = "auto") {
  await mockSeries();
  const first = chapters[0];
  const destination = { source: 1, number, action, title: "L’éveil", draftKey: crypto.randomUUID() };
  const proposal = await proposeBoard(emptyPlan, {
    scope: "chapter", threads: [], links: [], summary: "Une piste.",
    nodes: [{ id: "new:a", title: "Le passage" }, { id: "new:b", title: "Le refuge" }],
  }, { pages: [] }, destination);
  const turn = {
    _id: "turn", requestId: "request", status: "answered", settings: defaultOptions, text: "Prépare le chapitre " + number,
    plan: JSON.stringify({ message: "Vérifie le chapitre.", commands: [] }),
    storyProposals: [{ proposal, seriesId: series._id }], attachments: [], outputs: [], spent: 0, costKnown: true,
  };
  const queries = {
    "agent/studio:conversations": queryResult([{ title: "La suite", lastSelected: true }]),
    "agent/studio:get": queryResult({
      supportsStoryEditing: true, settings: defaultOptions, cards: [], memory: [], series: { id: series._id, title: series.title },
    }),
    "agent/studio:messages": queryResult({ page: [turn], isDone: true, continueCursor: "" }),
    "agent/keys:connection": queryResult({ connected: true }),
    "auth:getCurrentUser": queryResult({ _id: "creator" }),
  };
  const mutation = mock(async () => {});
  const view = await mount(first, "/atelier?projet=" + first._id, first.title, { series, chapters, queries, mutation });
  await openView(view.ui, "Agent IA");
  const region = within(await view.ui.findByRole("region", { name: "Proposition · Chapitre " + number }));
  return { ...view, region, destination, mutation };
}

test("la validation ouvre le projet du chapitre publié et y ajoute les cartes sans toucher au premier", async () => {
  const { region, selected, ui } = await offer(2);
  expect(region.getByText(/Sous la coquille/)).toBeTruthy();
  fireEvent.click(await region.findByRole("button", { name: "Ouvrir et appliquer" }));
  await selected(chapters[1].title);
  const dialog = within(await ui.findByRole("dialog", { name: "Trame" }));
  expect(await dialog.findByText("Le passage")).toBeTruthy();
  const current = () => readDraft("cloud:" + chapters[1]._id);
  await waitFor(async () => expect((await current()).comic.plot.beats).toHaveLength(2));
  expect((await current()).comic.plot.links).toHaveLength(1);
  expect((await readDraft("cloud:" + chapters[0]._id)).comic.plot).toBeUndefined();
});

test("l’agent crée un brouillon dans la série et ouvre sa trame au bon numéro", async () => {
  const { region, selected, destination, ui } = await offer(3);
  const key = draftStorageKey(destination.draftKey);
  expect(await readDraft(key)).toBeUndefined();
  fireEvent.click(await region.findByRole("button", { name: "Créer et ouvrir" }));
  await selected("Chapitre 3 · L’éveil");
  const dialog = within(await ui.findByRole("dialog", { name: "Trame" }));
  expect(viewTabs(ui)).toEqual(["script"]);
  expect(await dialog.findByText("Le refuge")).toBeTruthy();
  const draft = await readDraft(key);
  expect(draft.comic.targetSeries).toBe(series._id);
  expect(draft.comic.plot.beats).toHaveLength(2);
});

test("enchaîner les chapitres d’une série conserve le numéro de chaque brouillon sans doublon", async () => {
  const address = { ownerId: "creator", seriesId: series._id, draftKey: "first" };
  const source = { number: 1, draftKey: "first", title: "Début" };
  const fourth = { source: 1, number: 4, draftKey: "fourth", action: "auto" };
  const fifth = { source: 4, number: 5, draftKey: "fifth", action: "auto" };
  const comic = blankComic();
  await createChapterDraft(address, source, comic, fourth, emptyPlan, emptyPlan);
  await createChapterDraft({ ...address, draftKey: fourth.draftKey }, { ...fourth, title: "Suite" },
    comic, fifth, emptyPlan, emptyPlan);
  expect((await readChapterLinks(address)).map(link => link.number)).toEqual([4, 5]);
  await expect(createChapterDraft(address, source, comic, { ...fourth, draftKey: "copy" }, emptyPlan, emptyPlan))
    .rejects.toThrow("brouillon");
  expect(await readDraft(draftStorageKey("copy"))).toBeUndefined();
});

test("plusieurs brouillons au même numéro demandent un choix avant la validation", async () => {
  const items = ["Version A", "Version B"];
  for (const title of items) {
    const draftKey = crypto.randomUUID();
    await writeDraft(draftStorageKey(draftKey), { draftKey, comic: { ...blankComic(), targetSeries: series._id, title } });
  }
  const { region, selected, ui } = await offer(3);
  const picker = await region.findByRole("combobox", { name: "Brouillon du chapitre 3" });
  expect(region.getByRole("button", { name: "Ouvrir et appliquer" }).disabled).toBe(true);
  fireEvent.click(picker);
  const option = await ui.findByRole("option", { name: /Version B/ });
  fireEvent.pointerDown(option);
  fireEvent.click(option);
  expect(picker.textContent).toContain("Version B");
  expect(region.getByRole("button", { name: "Ouvrir et appliquer" }).disabled).toBe(false);
  fireEvent.click(region.getByRole("button", { name: "Ouvrir et appliquer" }));
  await selected("Version B");
});
