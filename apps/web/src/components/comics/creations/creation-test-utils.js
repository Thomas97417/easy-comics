import { mock, spyOn } from "bun:test";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterContextProvider } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react/pure";
import { ConvexProviderWithAuth } from "convex/react";
import { createElement } from "react";
import { delayedPage, mockClient, project } from "@/components/studio/projects/project-tabs-test-utils";
import { newPage } from "@/lib/comic/model";
import { draftStorageKey, writeDraft } from "@/lib/comic/storage";

export async function saveLocal(title, { key, draftKey = crypto.randomUUID(), cloud, ...comic } = {}) {
  await writeDraft(key ?? draftStorageKey(draftKey), { draftKey, comic: { title, pages: [newPage("Page 1")], ...comic }, cloud });
  return draftKey;
}

export async function mount(items = [], collections = [], queries = {}, { guest = false, home = false } = {}) {
  const Component = home ? (await import("@/components/landing/recent-creations")).RecentCreations
    : (await import("./project-list")).ProjectList;
  const root = createRootRoute();
  const paths = ["/", "/sign-in", "/mes-creations", "/series/$seriesId", "/atelier", "/publications/$publicationId"];
  const router = createRouter({
    routeTree: root.addChildren(paths.map((path) => createRoute({ path, getParentRoute: () => root }))),
    history: createMemoryHistory({ initialEntries: [home ? "/" : "/mes-creations"] }),
  });
  await router.load();
  const auth = { isAuthenticated: !guest, isLoading: false, fetchAccessToken: async () => "test" };
  const page = delayedPage();
  page.resolve(collections);
  const mutation = mock(async () => project);
  const projects = delayedPage();
  projects.resolve(items.map(p => ({ updatedAt: 1, ...p })));
  const client = mockClient(guest ? undefined : project, {
    mutation, chapters: items, queries: { "comicSeries:listMine": page, "comicProjects:studioList": projects, ...queries },
  });
  const watch = spyOn(client, "watchQuery");
  // Ne simuler le cache que pour la liste. L’accueil doit fonctionner même sans miniature.
  const cache = new QueryClient();
  if (!home) {
    for (const p of items) cache.setQueryData(["project-thumbnail", p.ownerId, p._id, p.revision], null);
  }
  const ui = render(createElement(RouterContextProvider, { router },
    createElement(ConvexProviderWithAuth, { client, useAuth: () => auth },
      createElement(QueryClientProvider, { client: cache }, createElement(Component)))));
  const button = name => ui.getByRole("button", { name });
  return { router, ui, button, mutation, watch };
}
