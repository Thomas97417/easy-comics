import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { ConvexProviderWithAuth } from "convex/react";
import { createElement } from "react";
import { draftStorageKey, listLocalDrafts, readDraft } from "@/lib/comic/storage";
import { studioSessionKey, validateStudioSearch } from "@/lib/comic/studio-session";
import { mockClient, setupProjectDom } from "../studio/projects/project-tabs-test-utils";

setupProjectDom();

async function openStudio() {
  const { CreateProjectButton } = await import("./landing-page");
  const { ProjectTabs } = await import("../studio/projects/project-tabs");
  const { PublicationProvider } = await import("../comics/publication/publication-session");
  const root = createRootRoute({
    component: () => createElement(PublicationProvider, { sessionId: "test" }, createElement(Outlet)),
  });
  const home = createRoute({ path: "/", getParentRoute: () => root, component: CreateProjectButton });
  const studio = createRoute({
    path: "/atelier", getParentRoute: () => root, validateSearch: validateStudioSearch,
    component: () => createElement(ProjectTabs, { search: studio.useSearch() }),
  });
  const router = createRouter({
    routeTree: root.addChildren([home, studio]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  const auth = { isAuthenticated: false, isLoading: false, fetchAccessToken: async () => null };
  const ui = render(createElement(ConvexProviderWithAuth, { client: mockClient(undefined, {}), useAuth: () => auth },
    createElement(QueryClientProvider, { client: new QueryClient() }, createElement(RouterProvider, { router }))));
  const link = await ui.findByRole("link", { name: "Créer un projet" });
  expect(link.getAttribute("href")).toBe("/atelier?nouveau=true");
  expect(ui.queryByRole("dialog")).toBeNull();
  expect(ui.queryByRole("button", { name: "Webtoon" })).toBeNull();
  fireEvent.click(link);
  const workspace = within(await ui.findByRole("main", { name: "Nouveau projet" }));
  const choose = name => fireEvent.click(workspace.getByRole("button", { name }));
  return { router, ui, workspace, choose };
}

test("l’accueil mène à l’atelier avant tout choix et la validation remplace l’écran de création", async () => {
  const { router, ui, workspace, choose } = await openStudio();
  expect(router.state.location.href).toBe("/atelier?nouveau=true");
  expect(ui.queryByRole("dialog")).toBeNull();
  expect(ui.queryByRole("tab")).toBeNull();
  expect(workspace.getByRole("button", { name: "Planches", pressed: true })).toBeTruthy();
  choose("Webtoon");
  expect(await listLocalDrafts()).toHaveLength(0);
  expect(window.localStorage.getItem(studioSessionKey())).toBeNull();
  choose("Webtoon vierge");
  await ui.findByRole("tab", { name: "Sans titre", selected: true });
  const search = router.state.location.search;
  expect(search.brouillon).toBeTruthy();
  expect(search.webtoon).toBe(true);
  expect(search.nouveau).toBeUndefined();
  await waitFor(async () => expect(await listLocalDrafts()).toHaveLength(1));
  await act(async () => router.history.back());
  await ui.findByRole("link", { name: "Créer un projet" });
  expect(router.state.location.pathname).toBe("/");
});

test("le bouton précédent du navigateur annule la création lancée depuis un projet", async () => {
  const { router, ui, choose } = await openStudio();
  choose("Page blanche");
  await ui.findByRole("tab", { name: "Sans titre", selected: true });
  const url = router.state.location.href;
  fireEvent.click(ui.getByRole("button", { name: "Nouveau projet" }));
  await ui.findByRole("main", { name: "Nouveau projet" });
  await act(async () => router.history.back());
  await ui.findByRole("tab", { name: "Sans titre", selected: true });
  expect(router.state.location.href).toBe(url);
  expect(await listLocalDrafts()).toHaveLength(1);
});

test("un invité choisit l’écriture dans l’atelier et arrive dans Trame sans autre formulaire", async () => {
  const { router, ui, workspace, choose } = await openStudio();
  expect(workspace.queryByRole("button", { name: /J’ai (une idée|un scénario|des dessins)/ })).toBeNull();
  choose("Webtoon");
  choose("Écrire dans Trame");
  const trame = within(await ui.findByRole("dialog", { name: "Trame" }));
  expect(trame.getByRole("tab", { name: "Chapitre", selected: true })).toBeTruthy();
  expect(trame.getByRole("textbox", { name: "Scénario du chapitre" }).value).toBe("");
  expect(ui.queryByRole("main", { name: "Nouveau projet" })).toBeNull();
  expect(ui.queryByRole("main", { name: "Canevas" })).toBeNull();
  expect(router.state.location.pathname).toBe("/atelier");
  const { brouillon, webtoon, nouveau } = router.state.location.search;
  expect(nouveau).toBeUndefined();
  expect(webtoon).toBe(true);
  await waitFor(async () => expect(await listLocalDrafts()).toHaveLength(1));
  expect((await readDraft(draftStorageKey(brouillon))).comic.pages[0].name).toBe("Séquence 1");
  await act(async () => router.history.back());
  await ui.findByRole("link", { name: "Créer un projet" });
});
