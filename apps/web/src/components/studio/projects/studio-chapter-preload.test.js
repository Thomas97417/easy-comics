import { expect, spyOn, test } from "bun:test";
import { act, fireEvent, waitFor } from "@testing-library/react/pure";
import { chapters, delayedPage, mockSeries, mount, series, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

test("les trois listes sont préchargées et apparaissent ensemble après les commandes du chapitre", async () => {
  await mockSeries();
  const [first] = chapters;
  const pending = Promise.withResolvers();
  const local = spyOn(await import("@/lib/comic/storage"), "listLocalDrafts").mockReturnValue(pending.promise);
  const published = delayedPage();
  const saved = delayedPage();
  const queries = { "comicSeries:studioChapters": published, "comicSeries:studioDrafts": saved };
  const { ui, button } = await mount(first, "/atelier?projet=" + first._id, first.title, { series, chapters, queries });
  const trigger = await ui.findByRole("button", { name: /Chapitre 1 ·/ });
  expect(published.listeners.size).toBeGreaterThan(0);
  expect(saved.listeners.size).toBeGreaterThan(0);
  expect(local).toHaveBeenCalledWith({ seriesId: series._id, ownerId: first.ownerId });
  const reads = local.mock.calls.length;
  fireEvent.mouseDown(trigger, { button: 0 });
  await waitFor(() => expect(trigger.getAttribute("aria-busy")).toBe("true"));
  const actions = [
    "Publier les modifications", "Historique des versions", "Renommer le chapitre", "Paramètres du projet", "Adapter en webtoon", "Exporter",
  ];
  const menuItems = () => ui.getAllByRole("menuitem").map(row => row.textContent.trim());
  const initial = [...actions, expect.stringContaining("Nouveau chapitre")];
  expect(menuItems()).toEqual(initial);
  await act(async () => published.resolve(chapters.map(({ _id, title, chapter }) => ({ projectId: _id, title, chapter }))));
  expect(menuItems()).toEqual(initial);
  await act(async () => pending.resolve([{ draftId: "local", title: "Sur le disque", pageCount: 1 }]));
  expect(menuItems()).toEqual(initial);
  await act(async () => saved.resolve([{ projectId: "cloud", title: "Sur le compte", pageCount: 2 }]));
  const menu = await ui.findByRole("menu");
  expect(menu.textContent).not.toContain("Chargement");
  expect(menuItems()).toEqual([
    ...actions,
    expect.stringContaining(first.title), expect.stringContaining(chapters[1].title),
    expect.stringContaining("Sur le compte"), expect.stringContaining("Sur le disque"), expect.stringContaining("Nouveau chapitre"),
  ]);
  fireEvent.keyDown(menu, { key: "Escape" });
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
  fireEvent.mouseDown(button(/Chapitre 1 ·/), { button: 0 });
  expect(await ui.findAllByRole("menuitem")).toHaveLength(actions.length + 5);
  expect(local.mock.calls.length).toBe(reads);
});

test("Échap annule aussi une ouverture demandée pendant le préchargement", async () => {
  await mockSeries();
  const [first] = chapters;
  const pending = Promise.withResolvers();
  spyOn(await import("@/lib/comic/storage"), "listLocalDrafts").mockReturnValue(pending.promise);
  const { ui } = await mount(first, "/atelier?projet=" + first._id, first.title, { series, chapters });
  const trigger = await ui.findByRole("button", { name: /Chapitre 1 ·/ });
  fireEvent.mouseDown(trigger, { button: 0 });
  await waitFor(() => expect(trigger.getAttribute("aria-busy")).toBe("true"));
  fireEvent.keyDown(trigger, { key: "Escape" });
  await act(async () => pending.resolve([]));
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(ui.queryByRole("menu")).toBeNull();
});

test("une série sans brouillon n’affiche aucune section temporaire", async () => {
  await mockSeries();
  const [first] = chapters;
  const { ui } = await mount(first, "/atelier?projet=" + first._id, first.title, { series, chapters });
  fireEvent.mouseDown(await ui.findByRole("button", { name: /Chapitre 1 ·/ }), { button: 0 });
  const menu = await ui.findByRole("menu");
  await waitFor(() => expect(ui.getByRole("button", { name: /Chapitre 1 ·/ }).hasAttribute("aria-busy")).toBe(false));
  expect(menu.textContent).toContain("Nouveau chapitre");
  expect(menu.textContent).not.toMatch(/brouillon|chargement/i);
});
