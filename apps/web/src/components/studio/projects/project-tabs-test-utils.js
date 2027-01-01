import { afterEach, beforeEach, jest, mock, spyOn } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterContextProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react/pure";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConvexProviderWithAuth } from "convex/react";
import { getFunctionName } from "convex/server";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { JSDOM } from "jsdom";
import { createElement, StrictMode, useLayoutEffect } from "react";
import { validateStudioSearch } from "@/lib/comic/studio-session";
import { newPage } from "@/lib/comic/model";
import { currentDraftKey, writeDraft } from "@/lib/comic/storage";

// Base UI conserve le dernier identifiant de focus entre deux fenêtres JSDOM.
// Éviter qu’un ancien cancelAnimationFrame annule l’ouverture du menu suivant.
let lastFrameId = 0;

function installDom() {
  const { window } = new JSDOM("<!doctype html>", { url: "http://localhost:3001/atelier", pretendToBeVisual: true });
  const offset = lastFrameId;
  const request = window.requestAnimationFrame.bind(window);
  const cancel = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => {
    lastFrameId = offset + request(callback);
    return lastFrameId;
  };
  window.cancelAnimationFrame = (id) => {
    if (id > offset) cancel(id - offset);
  };
  const globals = {
    window, document: window.document, Image: class { async decode() {} }, Node: window.Node, Element: window.Element, HTMLElement: window.HTMLElement,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: window.requestAnimationFrame,
    cancelAnimationFrame: window.cancelAnimationFrame,
    MutationObserver: window.MutationObserver,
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
    // Laisser TanStack Query terminer avant de retirer window, même si le test a simulé l’horloge.
    jest.useRealTimers();
    await new Promise(resolve => setTimeout(resolve, 0));
    window.close();
    mock.restore();
    Object.assign(globalThis, previous);
  };
}

export function queryResult(result) {
  const listeners = new Set();
  return {
    listeners,
    localQueryResult: () => result,
    onUpdate(update) {
      listeners.add(update);
      return () => listeners.delete(update);
    },
    resolve(next) {
      result = next;
      listeners.forEach((update) => update());
    },
  };
}

export function delayedPage() {
  const query = queryResult();
  return {
    ...query,
    resolve(page, continueCursor = "") {
      query.resolve({ page, isDone: !continueCursor, continueCursor });
    },
  };
}

export function mockClient(project, { action = async () => null, mutation, series, chapters = [], drafts = [], queries = {} }) {
  const projects = { page: chapters.length ? [...chapters, ...drafts] : [project], isDone: true, continueCursor: "" };
  const seriesList = { page: series ? [series] : [], isDone: true, continueCursor: "" };
  const draftList = {
    page: drafts.map(({ _id, title, draftKey, pageCount, updatedAt }) => ({ projectId: _id, title, draftKey, pageCount, updatedAt })),
    isDone: true, continueCursor: "",
  };
  const chapterList = {
    page: chapters.map(({ _id, title, chapter }) => ({ projectId: _id, title, chapter })),
    isDone: true, continueCursor: "",
  };
  const conversations = [];
  function queryKey(reference, args) {
    const cursor = args.paginationOpts?.cursor;
    return getFunctionName(reference) + (cursor ? ":" + cursor : "");
  }
  return {
    setAuth: (_, ready) => ready(!!project),
    clearAuth: () => {},
    action,
    mutation,
    async query(reference, args) {
      return this.watchQuery(reference, args).localQueryResult();
    },
    watchQuery: (reference, args) => queries[queryKey(reference, args)] ?? ({
      onUpdate: () => () => {},
      localQueryResult() {
        switch (getFunctionName(reference)) {
          case "comicProjects:studioList": return projects;
          case "comicSeries:studioList": return seriesList;
          case "comicProjects:getMine": return projects.page.find((item) => item?._id === args.projectId) ?? null;
          case "comicSeries:getMine": return args.seriesId === series?._id ? series : null;
          case "comicSeries:studioChapters": return chapterList;
          case "comicSeries:studioDrafts": return draftList;
          case "agent/studio:conversations": return conversations;
        }
      },
    }),
  };
}

let dispose;
let previousEnv;
let ProjectTabs;
export function setupProjectDom() {
  beforeEach(async () => {
    const env = { VITE_CONVEX_URL: "http://localhost:3210", VITE_CONVEX_SITE_URL: "http://localhost:3211" };
    previousEnv = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
    Object.assign(process.env, env);
    dispose = installDom();
  });

  afterEach(async () => {
    await dispose();
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

export function setupProjectTabs({ withDraft = true } = {}) {
  setupProjectDom();
  beforeEach(async () => {
    ProjectTabs = (await import("./project-tabs")).ProjectTabs;
    if (!withDraft) return;
    const original = {
      draftKey: crypto.randomUUID(),
      comic: { title: "L’orage", pages: [newPage("Ouverture"), newPage("Interlude")] },
    };
    await writeDraft(currentDraftKey, original);
  });
}

export const project = {
  _id: "cloud-id", draftKey: crypto.randomUUID(), ownerId: "creator", title: "Le rivage", revision: 1, pageCount: 1,
};

export const series = { _id: "dragon", title: "Le Dernier Dragon", chapterCount: 2, publishedChapterCount: 2 };
export const chapters = ["Le sommet des cendres", "Sous la coquille"].map((title, index) => ({
  ...project, title, _id: "project-" + index, draftKey: crypto.randomUUID(), chapter: index + 1,
  seriesId: series._id, publicationId: "chapter-" + index,
}));

export async function mockSeries(drafts = []) {
  const cloud = await import("@/lib/comic/cloud");
  return spyOn(cloud, "loadComicDraft").mockImplementation(async ({ _id }) => ({
    title: [...chapters, ...drafts].find((item) => item._id === _id).title,
    pages: [newPage("Départ")],
  }));
}

export async function mount(project, url = "/atelier", expected = "L’orage", collection = {}) {
  const { PublicationProvider } = await import("@/components/comics/publication/publication-session");
  const root = createRootRoute();
  const route = createRoute({ path: "/atelier", validateSearch: validateStudioSearch, getParentRoute: () => root });
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  await router.load();
  const auth = { isAuthenticated: !!project, isLoading: false, fetchAccessToken: async () => "test" };
  const Atelier = () => createElement(ProjectTabs, { search: route.useSearch(), ownerId: project?.ownerId });
  const ui = render(createElement(StrictMode, null, createElement(RouterContextProvider, { router },
    createElement(ConvexProviderWithAuth, { client: mockClient(project, collection), useAuth: () => auth },
      createElement(QueryClientProvider, { client: new QueryClient() },
        createElement(PublicationProvider, { owner: project?.ownerId, sessionId: "test" }, createElement(Atelier)))),
  )));
  const button = (name) => ui.getByRole("button", { name });
  const selected = (name) => ui.findByRole("tab", { name, selected: true });
  const choose = async (name) => {
    fireEvent.click(button("Ouvrir un projet"));
    fireEvent.click(await within(await ui.findByRole("dialog")).findByRole("button", { name }));
  };
  if (expected === null) await ui.findByRole("main", { name: "Nouveau projet" });
  else await selected(expected);
  return { ui, router, selected, button, choose };
}
