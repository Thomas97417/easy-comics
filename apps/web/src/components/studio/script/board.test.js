import { expect, test } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { defaultOptionsByProvider } from "@my-better-t-app/backend/agent/models";
import { beatTypes } from "@my-better-t-app/backend/story-plan";
import { proposeBoard } from "@my-better-t-app/backend/agent/story-edits";
import { emptyPlan } from "@/lib/comic/story/plan";
import { currentDraftKey, readDraft } from "@/lib/comic/storage";
import { parseSeries, readSeries } from "@/lib/comic/story/local-series";
import { chapters, mockSeries, mount, series, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openBoard as open } from "./board-test-utils";
import { openView } from "../views/view-test-utils";

setupProjectTabs();

test("relier les cartes, écrire depuis la planche et développer une idée de série dans le chapitre", async () => {
  const { dialog, click, tab } = await open(await mount());
  click("Utiliser cette trame");
  click("Relier · Le secret");
  click("Carte · La promesse");
  click("Carte · Le secret");
  click("Créer une page pour la carte");
  click("Voir les dialogues de la scène");
  expect(dialog.getByRole("region", { name: "Page 3" })).toBeTruthy();
  click("Le secret");
  expect(dialog.getByRole("button", { name: "Carte · Le secret", pressed: true })).toBeTruthy();
  tab("Série");
  click("Trois actes");
  click("Utiliser cette trame");
  click("Développer dans ce chapitre");
  expect(dialog.getByRole("button", { name: "Carte · Le désir", pressed: true })).toBeTruthy();
  await waitFor(async () => {
    const { comic } = await readDraft(currentDraftKey);
    expect(comic.plot.links).toHaveLength(5);
    expect(comic.plot.beats[2].pageId).toBe(comic.pages[2].id);
    expect(comic.plot.beats[4].seriesBeatId).toBe(comic.seriesPlot.beats[0].id);
  });
});

test("suivre un embranchement, revenir au choix et retrouver une carte par son contenu", async () => {
  const { click, dialog } = await open(await mount());
  click("Utiliser cette trame");
  click("Suivre le fil");
  expect(dialog.getByText("Quel fil suivre ?")).toBeTruthy();
  click(/En parallèle.*Le secret/);
  expect(dialog.getByText("Étape 2")).toBeTruthy();
  click("Revenir");
  click(/Provoque.*Le premier obstacle/);
  click(/Puis.*Le choix/);
  expect(dialog.getByText("Fin de cette branche")).toBeTruthy();
  click("Rechercher une carte");
  const input = dialog.getByRole("searchbox");
  input.focus();
  fireEvent.input(input, { target: { value: "avant le heros" } });
  fireEvent.keyUp(input, { key: "End" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(dialog.getByLabelText("Titre de la carte").value).toBe("Le secret");
});

test("un double-clic dans le vide crée une carte indépendante sur le fil actif après zoom et déplacement", async () => {
  window.PointerEvent ??= window.MouseEvent;
  const { dialog, click } = await open(await mount());
  click("Utiliser cette trame");
  fireEvent.click(dialog.getByRole("button", { name: "Le secret", pressed: false }));
  click("Cadrer toute la trame");
  click("Zoomer");
  const canvas = dialog.getByRole("group", { name: "Trame narrative" });
  canvas.getBoundingClientRect = () => ({ left: 20, top: 40 });
  const body = within(document.body);
  fireEvent.doubleClick(dialog.getByRole("button", { name: "Carte · Le secret" }));
  expect(body.queryByRole("menu")).toBeNull();
  fireEvent.pointerDown(canvas, { button: 0, clientX: 100, clientY: 100 });
  fireEvent.pointerMove(canvas, { clientX: 150, clientY: 125 });
  fireEvent.pointerUp(canvas, { clientX: 150, clientY: 125 });
  const point = { clientX: 820, clientY: 565, button: 0 };
  fireEvent.pointerDown(canvas, point);
  fireEvent.pointerUp(canvas, point);
  fireEvent.click(canvas, point);
  expect(body.queryByRole("menu")).toBeNull();
  fireEvent.doubleClick(canvas, point);
  const menu = within(await body.findByRole("menu", { name: "Type de la nouvelle carte" }));
  expect(menu.getByText("Le secret")).toBeTruthy();
  fireEvent.click(menu.getByRole("menuitem", { name: "Tournant" }));
  expect(dialog.getByText("5 cartes · 4 liens")).toBeTruthy();
  expect(dialog.getByRole("button", { name: "Le secret", pressed: true })).toBeTruthy();
  await waitFor(async () => {
    const { beats, links } = (await readDraft(currentDraftKey)).comic.plot;
    expect(beats[4]).toMatchObject({ type: "Tournant", thread: beats[2].thread, x: 494, y: 333 });
    expect(links.some(l => l.from === beats[4].id || l.to === beats[4].id)).toBe(false);
  });
  click("Annuler");
  expect(dialog.getByText("4 cartes · 4 liens")).toBeTruthy();
});

test("le double-clic permet de commencer une série vide sans modèle et sans lien", async () => {
  const { dialog, tab } = await open(await mount());
  tab("Série");
  const body = within(document.body);
  const canvas = dialog.getByRole("group", { name: "Trame narrative" });
  fireEvent.doubleClick(dialog.getByRole("button", { name: "Trois actes" }));
  expect(body.queryByRole("menu")).toBeNull();
  fireEvent.doubleClick(canvas, { clientX: 320, clientY: 200 });
  fireEvent.click(await body.findByRole("menuitem", { name: "Indice" }));
  expect(dialog.getByText("1 carte · 0 lien")).toBeTruthy();
  await waitFor(async () => {
    const { beats, links } = (await readDraft(currentDraftKey)).comic.seriesPlot;
    expect(beats).toMatchObject([{ type: "Indice", x: 214, y: 133, thread: "main" }]);
    expect(links).toEqual([]);
  });
});

test("lâcher un fil dans le vide propose les types et crée la carte et son lien en une seule action", async () => {
  window.PointerEvent ??= window.MouseEvent;
  const { dialog, click } = await open(await mount());
  click("Utiliser cette trame");
  click("Cadrer toute la trame");
  click("Zoomer");
  const canvas = dialog.getByRole("group", { name: "Trame narrative" });
  canvas.getBoundingClientRect = () => ({ left: 20, top: 40 });
  const port = dialog.getByRole("button", { name: "Relier · Le secret" });
  const end = { clientX: 1020, clientY: 540 };
  function drag(target, cancel = false) {
    document.elementFromPoint = () => target;
    fireEvent.pointerDown(port, { button: 0, clientX: 680, clientY: 370 });
    fireEvent.pointerMove(port, end);
    if (cancel) fireEvent.pointerCancel(port);
    else fireEvent.pointerUp(port, end);
  }
  const body = within(document.body);
  drag(document.body);
  drag(canvas, true);
  expect(body.queryByRole("menu")).toBeNull();
  drag(canvas);
  const menu = await body.findByRole("menu", { name: "Type de la nouvelle carte" });
  expect(within(menu).getAllByRole("menuitem").map(item => item.textContent)).toEqual([...beatTypes]);
  fireEvent.keyDown(menu, { key: "Escape" });
  await waitFor(() => expect(body.queryByRole("menu")).toBeNull());
  expect(dialog.getByText("4 cartes · 4 liens")).toBeTruthy();
  drag(canvas);
  fireEvent.click(await body.findByRole("menuitem", { name: "Révélation" }));
  expect(dialog.getByText("5 cartes · 5 liens")).toBeTruthy();
  await waitFor(async () => {
    const { beats, links } = (await readDraft(currentDraftKey)).comic.plot;
    expect(beats[4]).toMatchObject({ type: "Révélation", thread: beats[2].thread, x: 694, y: 333 });
    expect(links[4]).toEqual({ from: beats[2].id, to: beats[4].id, relation: "Résout" });
  });
  click("Annuler");
  expect(dialog.getByText("4 cartes · 4 liens")).toBeTruthy();
  drag(dialog.getByRole("button", { name: "Carte · La promesse" }));
  expect(dialog.getByText("4 cartes · 5 liens")).toBeTruthy();
  expect(body.queryByRole("menu")).toBeNull();
});

test("dans une série, Alt permet un déplacement libre et deux clics suffisent pour étendre un fil", async () => {
  window.PointerEvent ??= window.MouseEvent;
  const { dialog, click, tab } = await open(await mount());
  tab("Série");
  click("Utiliser cette trame");
  const canvas = dialog.getByRole("group", { name: "Trame narrative" });
  const card = dialog.getByRole("button", { name: "Carte · La promesse" });
  const end = { clientX: 250, clientY: 400, altKey: true };
  fireEvent.pointerDown(card, { button: 0, clientX: 250, clientY: 200 });
  fireEvent.pointerMove(card, end);
  fireEvent.pointerUp(card, end);
  fireEvent.click(card);
  expect(within(document.body).queryByRole("menu")).toBeNull();
  click("Relier · La promesse");
  fireEvent.click(canvas, { clientX: 810, clientY: 415 });
  fireEvent.click(await within(document.body).findByRole("menuitem", { name: "Question" }));
  await waitFor(async () => {
    const { beats, links } = (await readDraft(currentDraftKey)).comic.seriesPlot;
    expect(beats[0].y).toBe(200);
    expect(beats[4]).toMatchObject({ type: "Question", thread: beats[0].thread });
    expect(links[4]).toEqual({ from: beats[0].id, to: beats[4].id, relation: "Puis" });
  });
});

async function linked(collection) {
  await mockSeries();
  const chapter = chapters[0];
  const board = await open(await mount(chapter, "/atelier?projet=" + chapter._id, chapter.title, { series, chapters, ...collection }));
  board.tab("Série");
  return board;
}

test("la série reste modifiable sur cet appareil avec un serveur sans trame partagée", async () => {
  const { click, dialog } = await linked();
  const local = () => parseSeries(readSeries("creator/dragon"))?.plan;
  click("Utiliser cette trame");
  await waitFor(() => expect(local()?.beats).toHaveLength(4));
  click("Annuler");
  await waitFor(() => expect(local()?.beats).toHaveLength(0));
  click("Rétablir");
  await waitFor(() => expect(local()?.beats).toHaveLength(4));
  expect(dialog.getByText(/Partagée sur cet appareil uniquement/)).toBeTruthy();
  expect(readSeries("autre/dragon")).toBeNull();
});

test("une série partagée est enregistrée avec sa révision dès la fermeture", async () => {
  const saves = [];
  const { click } = await linked({
    series: { ...series, plotRevision: 7 },
    mutation: async (ref, args) => {
      if (getFunctionName(ref) === "comicSeries:saveStoryPlan") saves.push(args);
      return 8;
    },
  });
  click("Utiliser cette trame");
  click("Terminer");
  await waitFor(() => expect(saves).toHaveLength(1));
  expect(saves[0]).toMatchObject({ seriesId: series._id, revision: 7 });
  expect(JSON.parse(saves[0].data).beats).toHaveLength(4);
  expect(readSeries("creator/dragon")).toBeNull();
});

test("une carte de série créée dans le chat passe par la sauvegarde et l’historique de Trame", async () => {
  const saves = [];
  const query = value => ({ onUpdate: () => () => {}, localQueryResult: () => value });
  const proposal = await proposeBoard(emptyPlan, {
    scope: "series", nodes: [{ id: "new:a", title: "L’éveil", chapter: 2 }], links: [], threads: [],
  }, { pages: [] });
  const settings = { ...defaultOptionsByProvider.openrouter, direct: true };
  const turn = {
    _id: "id", requestId: "id", text: "Crée la carte.", settings, status: "answered", attachments: [],
    plan: JSON.stringify({ message: "Un indice.", commands: [] }), outputs: [], costKnown: true, spent: 0,
    storyProposals: [{ proposal, seriesId: series._id }],
  };
  const chapter = chapters[0];
  await mockSeries();
  const { button, ui } = await mount(chapter, "/atelier?projet=" + chapter._id, chapter.title, {
    series: { ...series, plotRevision: 7 }, chapters,
    mutation: async (ref, args) => {
      if (getFunctionName(ref) === "comicSeries:saveStoryPlan") saves.push(args);
      return 8;
    },
    queries: {
      "auth:getCurrentUser": query({ _id: "creator" }),
      "agent/keys:connection": query({ connected: true }),
      "agent/studio:conversations": query([{ title: "Conversation 1", working: false }]),
      "agent/studio:get": query({ settings, series: { id: series._id, title: series.title },
        cards: [], supportsStoryPlan: true, supportsStoryEditing: true }),
      "agent/studio:messages": query({ page: [turn], isDone: true, continueCursor: "" }),
    },
  });
  await openView(ui, "Agent IA");
  const area = within(await ui.findByRole("region", { name: "Proposition · Série" }));
  expect(saves).toHaveLength(0);
  fireEvent.click(area.getByRole("button", { name: "Appliquer" }));
  await waitFor(() => expect(saves).toHaveLength(1));
  expect(saves[0]).toMatchObject({ seriesId: series._id, revision: 7 });
  expect(JSON.parse(saves[0].data).beats[0]).toMatchObject({ title: "L’éveil", chapter: 2 });
  const board = await open({ button, ui });
  board.tab("Série");
  expect(board.dialog.getByRole("button", { name: "Carte · L’éveil" })).toBeTruthy();
  board.click("Annuler");
  expect(board.dialog.queryByRole("button", { name: "Carte · L’éveil" })).toBeNull();
});

test("depuis une carte, l’agent prépare la demande avec la série et le chapitre et attend l’envoi", async () => {
  const query = value => ({ onUpdate: () => () => {}, localQueryResult: () => value });
  const sent = [];
  const chapter = chapters[0];
  await mockSeries();
  const studio = await mount(chapter, "/atelier?projet=" + chapter._id, chapter.title, {
    series: { ...series, plotRevision: 1, plot: { ...emptyPlan, summary: "Le dragon perd la mémoire." } }, chapters,
    mutation: async (ref, args) => { if (getFunctionName(ref) === "agent/turns:send") sent.push(args); },
    queries: {
      "auth:getCurrentUser": query({ _id: "creator" }),
      "agent/keys:connection": query({ connected: true }),
      "agent/studio:conversations": query([{ title: "Conversation 1", working: false }]),
      "agent/studio:get": query({ settings: defaultOptionsByProvider.openrouter, series: { id: series._id, title: series.title },
        cards: [], supportsStoryPlan: true }),
      "agent/studio:messages": query({ page: [], isDone: true, continueCursor: "" }),
    },
  });
  const { click } = await open(studio);
  click("Utiliser cette trame");
  click("Créer une page pour la carte");
  click("Dialogues IA");
  const input = await studio.ui.findByRole("textbox", { name: "Message à l’agent" });
  await waitFor(() => expect(input.value).toContain("La promesse"));
  expect(input.value).toContain("page 2");
  expect(sent).toHaveLength(0);
  fireEvent.click(studio.button("Envoyer"));
  await waitFor(() => expect(sent).toHaveLength(1));
  const { storyPlan } = JSON.parse(sent[0].context);
  expect(storyPlan.series).toContain("Le dragon perd la mémoire.");
  expect(storyPlan.chapter).toContain("La promesse");
});
