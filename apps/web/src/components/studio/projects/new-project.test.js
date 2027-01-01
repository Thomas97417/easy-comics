import { expect, mock, spyOn, test } from "bun:test";
import { getFunctionName } from "convex/server";
import { fireEvent, waitFor, within } from "@testing-library/react/pure";
import { sampleComic } from "@/lib/comic/sample";
import { currentDraftKey, draftStorageKey, readDraft } from "@/lib/comic/storage";
import { mount, project, queryResult, setupProjectTabs } from "./project-tabs-test-utils";
import { viewTabs } from "../views/view-test-utils";

setupProjectTabs();

async function start({ ui, button }, name, webtoon = false) {
  fireEvent.click(button("Nouveau projet"));
  const workspace = within(await ui.findByRole("main", { name: "Nouveau projet" }));
  if (webtoon) fireEvent.click(workspace.getByRole("button", { name: "Webtoon" }));
  fireEvent.click(workspace.getByRole("button", { name }));
}

function type(field, value) {
  field.focus();
  fireEvent.input(field, { target: { value } });
  fireEvent.keyUp(field, { key: "End" });
}

function openedDraft(router) {
  return readDraft(draftStorageKey(router.state.location.search.brouillon));
}

test("Écrire dans Trame ouvre le chapitre du nouveau projet et garde l’idée dans son brouillon", async () => {
  const app = await mount();
  await start(app, "Écrire dans Trame");
  const trame = within(await app.ui.findByRole("dialog", { name: "Trame" }));
  expect(viewTabs(app.ui)).toEqual(["script"]);
  expect(trame.getByRole("tab", { name: "Chapitre", selected: true })).toBeTruthy();
  expect(app.button("Vue précédente").disabled).toBe(true);
  expect(trame.getByRole("button", { name: "Idée libre" })).toBeTruthy();
  const field = trame.getByRole("textbox", { name: "Scénario du chapitre" });
  expect(document.activeElement).toBe(field);
  type(field, "La baleine chante au lever du jour.");
  fireEvent.blur(field);
  const url = app.router.state.location.href;
  expect(url).not.toContain("baleine");
  await waitFor(async () => expect((await openedDraft(app.router))?.comic.scenario).toBe(field.value));
  const { comic } = await openedDraft(app.router);
  expect(comic.pages).toHaveLength(1);
  expect(comic.pages[0].scene).toBeUndefined();
  expect(comic.plot).toBeUndefined();
  expect((await readDraft(currentDraftKey)).comic.scenario).toBeUndefined();
  fireEvent.click(app.ui.getByRole("tab", { name: "L’orage" }));
  await app.selected("L’orage");
  expect(app.ui.queryByRole("dialog", { name: "Trame" })).toBeNull();
  fireEvent.click(app.ui.getByRole("tab", { name: "Sans titre" }));
  await app.selected("Sans titre");
  expect(app.ui.getByRole("textbox", { name: "Scénario du chapitre" }).value).toBe(field.value);
  fireEvent.click(app.button("Terminer"));
  await app.ui.findByRole("main", { name: "Canevas" });
  expect(viewTabs(app.ui)).toEqual(["script", "canvas"]);
  fireEvent.click(app.button("Vue précédente"));
  expect(app.ui.getByRole("dialog", { name: "Trame" })).toBeTruthy();
  app.ui.unmount();
  const reopened = await mount(undefined, url, "Sans titre");
  expect(await reopened.ui.findByRole("dialog", { name: "Trame" })).toBeTruthy();
  expect(viewTabs(reopened.ui)).toEqual(["script", "canvas"]);
  expect((await openedDraft(reopened.router)).comic.scenario).toBe(comic.scenario);
});

test("le découpage est facultatif dans Trame, lie les scènes aux pages et s’annule en une fois", async () => {
  const app = await mount();
  await start(app, "Écrire dans Trame");
  const trame = within(await app.ui.findByRole("dialog", { name: "Trame" }));
  const input = trame.getByRole("textbox", { name: "Scénario du chapitre" });
  const scenario = "Au phare.\nLe jour se lève.\n\nUne baleine chante.";
  type(input, scenario);
  fireEvent.blur(input);
  const split = trame.getByRole("button", { name: /^Créer 2 scènes/ });
  expect(split.textContent).toContain("Une carte et une page");
  fireEvent.click(split);
  expect(trame.getByRole("button", { name: "Carte · Une baleine chante." })).toBeTruthy();
  fireEvent.click(trame.getByRole("button", { name: "Annuler" }));
  expect(trame.getByRole("button", { name: /^Créer 2 scènes/ })).toBeTruthy();
  await waitFor(async () => {
    const { comic } = await openedDraft(app.router);
    expect(comic.scenario).toBe(scenario);
    expect(comic.pages).toHaveLength(1);
    expect(comic.plot).toBeUndefined();
  });
  fireEvent.click(trame.getByRole("button", { name: "Rétablir" }));
  fireEvent.click(trame.getByRole("button", { name: "Terminer" }));
  const canvas = within(await app.ui.findByRole("main", { name: "Canevas" }));
  const toggle = canvas.getByRole("button", { name: "Notes de scène" });
  expect(toggle.textContent).toContain("Au phare.");
  fireEvent.click(toggle);
  fireEvent.click(canvas.getByRole("button", { name: "Modifier dans Trame" }));
  const note = await app.ui.findByRole("textbox", { name: "Indications de scène · Page 1" });
  expect(note.value).toBe("Au phare.\nLe jour se lève.");
  const { comic } = await openedDraft(app.router);
  expect(comic.scenario).toBe(scenario);
  expect(comic.pages.map(p => p.scene)).toEqual([note.value, "Une baleine chante."]);
  expect(comic.plot.beats.map(beat => beat.pageId)).toEqual(comic.pages.map(p => p.id));
  expect(comic.plot.links).toHaveLength(1);
  expect(comic.pages.every(p => !p.layers.length)).toBe(true);
});

test("une idée ouvre le même espace d’écriture en webtoon et peut devenir une séquence", async () => {
  const app = await mount();
  await start(app, "Écrire dans Trame", true);
  const input = await app.ui.findByRole("textbox", { name: "Scénario du chapitre" });
  const idea = "Au fond du lac, une ville s’éveille.";
  type(input, idea);
  fireEvent.blur(input);
  const split = app.button(/^Créer une scène/);
  expect(split.textContent).toContain("Une carte et une séquence");
  fireEvent.click(split);
  fireEvent.click(app.button("Terminer"));
  await app.ui.findByRole("button", { name: "Importer un chapitre" });
  await waitFor(async () => {
    const { comic } = await openedDraft(app.router);
    expect(comic.webtoon).toBe(true);
    expect(comic.pages[0]).toMatchObject({ name: "Séquence 1", scene: idea, layers: [] });
  });
});

test("l’écriture dans Trame ne lance ni conversation ni génération pour un compte connecté", async () => {
  const mutation = mock(async () => {});
  const queries = {
    "auth:getCurrentUser": queryResult({ _id: project.ownerId }),
    "comicProjects:getMineByDraft": queryResult(null),
  };
  const app = await mount(project, "/atelier", "L’orage", { queries, mutation });
  await start(app, "Écrire dans Trame");
  await app.ui.findByRole("textbox", { name: "Scénario du chapitre" });
  expect(app.button("Trame").getAttribute("aria-pressed")).toBe("true");
  expect(viewTabs(app.ui)).toEqual(["script"]);
  expect(mutation.mock.calls.map(([ref]) => getFunctionName(ref))).not.toContain("agent/turns:send");
});

test("Page blanche donne directement accès à l’import des dessins sur le canevas", async () => {
  const app = await mount();
  await start(app, "Page blanche");
  await app.selected("Sans titre");
  expect(viewTabs(app.ui)).toEqual(["canvas"]);
  const canvas = within(await app.ui.findByRole("main", { name: "Canevas" }));
  expect(app.ui.queryByRole("dialog")).toBeNull();
  const picker = spyOn(window.HTMLInputElement.prototype, "click").mockImplementation(() => {});
  fireEvent.click(canvas.getByRole("button", { name: "Importer des images" }));
  expect(picker).toHaveBeenCalledTimes(1);
});

const sample = /Créer à partir d’un exemple/;

test("l’exemple ouvre directement la première page originale sur le canevas dans un nouveau projet", async () => {
  const app = await mount();
  await start(app, sample);
  await app.selected(sampleComic.title);
  expect(viewTabs(app.ui)).toEqual(["canvas"]);
  const canvas = within(app.ui.getByRole("main", { name: "Canevas" }));
  expect(canvas.getByRole("img", { name: "Planche Page 1" })).toBeTruthy();
  expect(app.ui.queryByRole("dialog")).toBeNull();
  expect(app.ui.queryByRole("main", { name: "Nouveau projet" })).toBeNull();
  expect(app.button("Vue précédente").disabled).toBe(true);
  expect(app.button("Dialogue").getAttribute("aria-pressed")).toBe("false");
  await waitFor(async () => expect((await openedDraft(app.router))?.comic.pages).toEqual([sampleComic.pages[0]]));
  expect((await readDraft(currentDraftKey)).comic.title).toBe("L’orage");
});

test("une copie modifiée se rouvre telle quelle et le prochain exemple repart de l’original", async () => {
  const app = await mount();
  await start(app, sample);
  await app.selected(sampleComic.title);
  const first = app.router.state.location;
  const dialogue = comic => comic.pages[0].layers.find(layer => layer.id === "dialogue").text;
  const initial = dialogue(sampleComic);
  fireEvent.click(app.button("Dialogue"));
  const field = app.ui.getByRole("textbox", { name: "Contenu du texte" });
  type(field, "Tu vois le phare ?");
  fireEvent.blur(field);
  await waitFor(async () => expect(dialogue((await openedDraft(app.router)).comic)).toBe("Tu vois le phare ?"));
  await start(app, sample);
  await app.selected(sampleComic.title + " (2)");
  expect(app.router.state.location.search.brouillon).not.toBe(first.search.brouillon);
  await waitFor(async () => expect(dialogue((await openedDraft(app.router)).comic)).toBe(initial));
  expect(dialogue(sampleComic)).toBe(initial);
  app.ui.unmount();

  const reopened = await mount(undefined, first.href, sampleComic.title);
  fireEvent.click(reopened.button("Dialogue"));
  expect(reopened.ui.getByRole("textbox", { name: "Contenu du texte" }).value).toBe("Tu vois le phare ?");
});

test("en webtoon la première planche tient dans une seule séquence avec tous ses calques", async () => {
  const app = await mount();
  await start(app, sample, true);
  await app.ui.findByRole("button", { name: "Importer un chapitre" });
  expect(app.ui.queryByRole("dialog")).toBeNull();
  await waitFor(async () => expect((await openedDraft(app.router))?.comic.webtoon).toBe(true));
  const { comic } = await openedDraft(app.router);
  expect(comic.pages).toHaveLength(1);
  expect(comic.pages[0]).toMatchObject({ width: 1080, height: 1512 });
  expect(comic.pages[0].layers.map(layer => layer.id)).toEqual(sampleComic.pages[0].layers.map(layer => layer.id));
});
