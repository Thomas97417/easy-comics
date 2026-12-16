import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterContextProvider, useLocation } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { ConvexProviderWithAuth } from "convex/react";
import { getFunctionName } from "convex/server";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { JSDOM } from "jsdom";
import { createElement, useLayoutEffect } from "react";
import { newPage } from "@/lib/comic/model";
import { currentDraftKey, draftStorageKey, listLocalDrafts, readDraft, writeDraft } from "@/lib/comic/storage";

function installDom() {
  const { window } = new JSDOM("<!doctype html>", { url: "http://localhost:3001/atelier", pretendToBeVisual: true });
  const globals = {
    window, document: window.document, Image: class { async decode() {} }, Node: window.Node, Element: window.Element, HTMLElement: window.HTMLElement,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    indexedDB: new IDBFactory(), IDBKeyRange,
  };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  window.HTMLElement.prototype.attachEvent = () => {};
  window.HTMLElement.prototype.detachEvent = () => {};
  window.HTMLCanvasElement.prototype.getContext = () => null;
  Object.defineProperty(document, "fonts", { value: { load: async () => [] } });
  spyOn(effects, "useIsoLayoutEffect").mockImplementation(useLayoutEffect);
  spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(null));
  return async () => {
    await act(async () => cleanup());
    await new Promise((resolve) => { indexedDB.deleteDatabase("easy-comics").onsuccess = resolve; });
    window.close();
    mock.restore();
    Object.assign(globalThis, previous);
  };
}

function mockClient(project) {
  const projects = { page: [project], isDone: true, continueCursor: "" };
  const conversations = [];
  return {
    setAuth: (_, ready) => ready(!!project),
    clearAuth: () => {},
    watchQuery: (reference) => ({
      onUpdate: () => () => {},
      localQueryResult() {
        switch (getFunctionName(reference)) {
          case "comicProjects:listMine": return projects;
          case "comicProjects:getMine": return project;
          case "agent/studio:conversations": return conversations;
        }
      },
    }),
  };
}

let dispose;
let previousEnv;
let ProjectTabs;
beforeEach(async () => {
  const env = { VITE_CONVEX_URL: "http://localhost:3210", VITE_CONVEX_SITE_URL: "http://localhost:3211" };
  previousEnv = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  ProjectTabs = (await import("./project-tabs")).ProjectTabs;
  dispose = installDom();
});

afterEach(async () => {
  await dispose();
  for (const [key, value] of Object.entries(previousEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const project = {
  _id: "cloud-id", draftKey: crypto.randomUUID(), ownerId: "creator", title: "Le rivage", revision: 1, pageCount: 1,
};

async function mount(project) {
  const original = {
    draftKey: crypto.randomUUID(),
    comic: { title: "L’orage", pages: [newPage("Ouverture"), newPage("Interlude")] },
  };
  await writeDraft(currentDraftKey, original);
  const root = createRootRoute();
  const router = createRouter({
    routeTree: root.addChildren([createRoute({ path: "/atelier", getParentRoute: () => root })]),
    history: createMemoryHistory({ initialEntries: ["/atelier"] }),
  });
  await router.load();
  const auth = { isAuthenticated: !!project, isLoading: false, fetchAccessToken: async () => "test" };
  const Atelier = () => createElement(ProjectTabs, { search: useLocation().search });
  const ui = render(createElement(RouterContextProvider, { router },
    createElement(ConvexProviderWithAuth, { client: mockClient(project), useAuth: () => auth }, createElement(Atelier)),
  ));
  const button = (name) => ui.getByRole("button", { name });
  const selected = (name) => ui.findByRole("tab", { name, selected: true });
  const choose = async (name) => {
    fireEvent.click(button("Ouvrir un projet"));
    fireEvent.click(await within(await ui.findByRole("dialog")).findByRole("button", { name }));
  };
  await selected("L’orage");
  return { ui, router, selected, button, choose };
}

test("ouvrir une création du compte depuis le menu télécharge le projet une seule fois", async () => {
  const cloud = await import("@/lib/comic/cloud");
  const download = spyOn(cloud, "loadComicDraft").mockResolvedValue({ title: project.title, pages: [newPage("Départ")] });
  const { ui, button, selected, choose } = await mount(project);
  fireEvent.mouseDown(button("Projet · L’orage"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Ouvrir un projet" }));
  const picker = within(await ui.findByRole("dialog"));
  await picker.findByRole("button", { name: /L’orage/ });
  const input = picker.getByRole("searchbox");
  input.focus();
  fireEvent.input(input, { target: { value: "RIVAGE" } });
  fireEvent.keyUp(input, { key: "E" });
  expect(picker.queryByRole("button", { name: /L’orage/ })).toBeNull();
  fireEvent.click(await picker.findByRole("button", { name: /Le rivage/ }));
  await selected("Le rivage");
  fireEvent.click(ui.getByRole("tab", { name: "L’orage" }));
  await selected("L’orage");
  await choose(/Le rivage.*Ouvert/);
  await selected("Le rivage");
  expect(ui.getAllByRole("tab")).toHaveLength(2);
  expect(download).toHaveBeenCalledTimes(1);
});

test("l’atelier retrouve les modifications locales et garde des sélections et historiques indépendants", async () => {
  await writeDraft(draftStorageKey(project.draftKey), {
    draftKey: project.draftKey,
    comic: { title: "Le rivage modifié", pages: [newPage("Départ")] },
    cloud: { projectId: project._id, ownerId: project.ownerId, revision: 1, clean: false },
  });
  const { ui, router, selected, button, choose } = await mount(project);
  expect((await listLocalDrafts()).map(({ title }) => title)).toEqual(["L’orage"]);
  fireEvent.click(button(/Interlude.*calque/));
  fireEvent.click(button("Ajouter un texte"));
  await choose(/Le rivage/);
  await selected("Le rivage modifié");
  expect(router.state.location.search.projet).toBe(project._id);
  expect(button("Annuler").disabled).toBe(true);
  fireEvent.click(ui.getByRole("tab", { name: "L’orage" }));
  await selected("L’orage");
  expect(ui.getByRole("img", { name: "Planche Interlude" })).toBeTruthy();
  expect(button("Annuler").disabled).toBe(false);
  await choose(/Le rivage modifié.*Ouvert/);
  await selected("Le rivage modifié");
  expect(ui.getAllByRole("tab")).toHaveLength(2);
  expect((await readDraft(currentDraftKey)).comic.pages[1].layers).toHaveLength(1);
});

test("sans compte, la fermeture et la navigation au clavier préservent les brouillons homonymes", async () => {
  const { ui, router, selected, button, choose } = await mount();
  fireEvent.click(button("Nouveau projet"));
  fireEvent.click(await ui.findByRole("button", { name: "Créer le projet" }));
  await selected("Sans titre");
  const draftId = router.state.location.search.brouillon;
  const key = draftStorageKey(draftId);
  fireEvent.click(button("Ajouter un texte"));
  await waitFor(() => expect(button("Fermer Sans titre").disabled).toBe(false));
  fireEvent.click(button("Fermer Sans titre"));
  await selected("L’orage");
  expect((await readDraft(key)).comic.pages[0].layers).toHaveLength(1);
  await choose(/Sans titre/);
  await selected("Sans titre");
  expect(ui.getAllByRole("tab")).toHaveLength(2);
  fireEvent.click(button("Nouveau projet"));
  fireEvent.click(await ui.findByRole("button", { name: "Créer le projet" }));
  const second = await selected("Sans titre (2)");
  await waitFor(() => expect(button("Fermer Sans titre (2)").disabled).toBe(false));
  second.focus();
  fireEvent.keyDown(second, { key: "ArrowLeft" });
  const first = await selected("Sans titre");
  expect(router.state.location.search.brouillon).toBe(draftId);
  fireEvent.keyDown(first, { key: "Delete" });
  await waitFor(() => expect(ui.getAllByRole("tab")).toHaveLength(2));
  expect((await readDraft(key)).comic.pages[0].layers).toHaveLength(1);
  expect(document.activeElement).toBe(await selected("Sans titre"));
});
