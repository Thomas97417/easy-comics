import { expect, spyOn, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider,
} from "@tanstack/react-router";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { ConvexProviderWithAuth } from "convex/react";
import { createElement } from "react";
import { mockClient, project, setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";

setupProjectDom();

const first = { ...project, title: "Ligne Zéro", updatedAt: 1 };
const second = { ...first, _id: "suite", title: "Le terminus", draftKey: crypto.randomUUID() };

async function mount() {
  const { PublicationProvider } = await import("./publication-session");
  const { Route } = await import("@/routes/mes-creations");
  const root = createRootRoute({
    component: () => createElement(PublicationProvider, { owner: first.ownerId, sessionId: "test" }, createElement(Outlet)),
  });
  const creations = Route.update({ id: "/mes-creations", path: "/mes-creations", getParentRoute: () => root });
  const catalog = createRoute({ path: "/catalogue", component: () => "Catalogue", getParentRoute: () => root });
  const router = createRouter({
    routeTree: root.addChildren([creations, catalog]),
    history: createMemoryHistory({ initialEntries: ["/mes-creations?publier=" + first._id] }),
  });
  const client = mockClient(first, { chapters: [first, second] });
  const cache = new QueryClient();
  for (const item of [first, second]) cache.setQueryData(["project-thumbnail", item.ownerId, item._id, item.revision], null);
  const useAuth = () => ({ isAuthenticated: true, isLoading: false });
  await router.load();
  const ui = render(createElement(ConvexProviderWithAuth, { client, useAuth },
    createElement(QueryClientProvider, { client: cache }, createElement(RouterProvider, { router }))));
  const form = async () => within(await ui.findByRole("dialog", { name: "Publier un chapitre" }));
  async function minimize(dialog) {
    await act(async () => fireEvent.click(dialog.getByRole("button", { name: "Réduire" })));
    expect(ui.queryByRole("dialog")).toBeNull();
  }
  return { router, ui, client, form, minimize };
}

test("Mes créations enchaîne deux chapitres d’une nouvelle série même après navigation", async () => {
  const cloud = await import("@/lib/comic/cloud");
  const pending = Promise.withResolvers();
  const publish = spyOn(cloud, "publishSavedComic").mockReturnValueOnce(pending.promise).mockResolvedValue({ publicationId: "deux" });
  const { router, ui, client, form, minimize } = await mount();
  const one = await form();
  fireEvent.click(one.getByRole("button", { name: "Publier le chapitre" }));
  await minimize(one);
  await act(async () => router.navigate({ to: "/mes-creations", search: { publier: second._id } }));
  const two = await form();
  fireEvent.mouseDown(two.getByRole("button", { name: "Nouvelle série" }), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitemradio", { name: "Ligne Zéro En création" }));
  fireEvent.click(two.getByRole("button", { name: "Publier le chapitre" }));
  expect(two.getByText("En attente · position 2")).toBeTruthy();
  await minimize(two);
  await act(async () => router.navigate({ to: "/catalogue" }));
  const dock = within(await ui.findByRole("complementary", { name: "Suivi des publications" }));
  expect(dock.getByText("Le terminus")).toBeTruthy();
  expect(publish).toHaveBeenCalledTimes(1);
  // L’abonnement du premier projet peut encore renvoyer sa version avant publication.
  spyOn(client, "query").mockResolvedValueOnce(first).mockResolvedValue({ ...first, chapter: 1, publicationId: "un", seriesId: "tram" });
  await act(async () => pending.resolve({ publicationId: "un" }));
  await waitFor(() => expect(dock.getAllByRole("link", { name: "Voir le chapitre" })).toHaveLength(2));
  expect(publish.mock.calls[1][0]._id).toBe(second._id);
  expect(publish.mock.calls[1][1]).toMatchObject({ seriesId: "tram", chapterTitle: second.title });
  expect(publish.mock.calls[1][1].seriesTitle).toBeUndefined();
  expect(router.state.location.pathname).toBe("/catalogue");
});

test("Modifier rouvre le projet en échec avec les titres et le résumé saisis avant la navigation", async () => {
  const cloud = await import("@/lib/comic/cloud");
  const pending = Promise.withResolvers();
  const publish = spyOn(cloud, "publishSavedComic").mockReturnValueOnce(pending.promise).mockResolvedValue({ publicationId: "un" });
  const { router, ui, form, minimize } = await mount();
  const dialog = await form();
  function fill(label, value) {
    const field = dialog.getByLabelText(label);
    field.focus();
    fireEvent.input(field, { target: { value } });
    fireEvent.keyUp(field, { key: "e" });
  }
  fill("Titre de la série", "Le dernier tram");
  fill("Titre du chapitre", "Le départ");
  fill(/Résumé/, "Un tram passe à minuit.");
  fireEvent.click(dialog.getByRole("button", { name: "Publier le chapitre" }));
  await minimize(dialog);
  await act(async () => router.navigate({ to: "/catalogue" }));
  await act(async () => pending.reject(new Error("Transfert impossible")));
  await act(async () => fireEvent.click(await ui.findByRole("link", { name: "Modifier" })));
  const reopened = await form();
  expect(reopened.getByLabelText("Titre de la série").value).toBe("Le dernier tram");
  expect(reopened.getByLabelText("Titre du chapitre").value).toBe("Le départ");
  expect(reopened.getByLabelText(/Résumé/).value).toBe("Un tram passe à minuit.");
  expect(publish).toHaveBeenCalledTimes(1);
  await act(async () => fireEvent.click(reopened.getByRole("button", { name: "Publier le chapitre" })));
  expect(await ui.findByRole("link", { name: "Voir le chapitre" })).toBeTruthy();
  expect(publish).toHaveBeenCalledTimes(2);
});
