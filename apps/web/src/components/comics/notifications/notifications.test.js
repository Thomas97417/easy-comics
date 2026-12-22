import { expect, test } from "bun:test";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render } from "@testing-library/react/pure";
import { ConvexProviderWithAuth } from "convex/react";
import { getFunctionName } from "convex/server";
import { createElement } from "react";
import { followedSeriesLink } from "@/lib/comic/notifications";
import { Route } from "@/routes/notifications";
import { setupReaderTests } from "../reader/reader-test-utils";

setupReaderTests();

test("les onglets de Notifications reflètent l’URL et conservent les actions du fil", async () => {
  const root = createRootRoute();
  const route = Route.update({ id: "/notifications", path: "/notifications", getParentRoute: () => root });
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: ["/notifications"] }),
  });
  const activity = {
    _id: "notice", kind: "publication", publicationId: "retour", title: "Le retour",
    creatorName: "Camille", publishedAt: Date.now(), read: false,
  };
  const values = {
    "comicNotifications:listMine": { page: [activity], isDone: true, continueCursor: "" },
    "chapterAlerts:preferences": { enabled: true, verified: true, subscribed: false },
    "chapterAlerts:followedSeries": { page: [], isDone: true, continueCursor: "" },
  };
  const writes = [];
  const client = {
    setAuth: (_, ready) => ready(true),
    clearAuth: () => {},
    watchQuery: ref => ({ localQueryResult: () => values[getFunctionName(ref)], onUpdate: () => () => {} }),
    mutation: async (ref, args) => { writes.push([getFunctionName(ref), args]); },
  };
  const useAuth = () => ({ isAuthenticated: true, isLoading: false });
  await router.load();
  const ui = render(createElement(ConvexProviderWithAuth, { client, useAuth }, createElement(RouterProvider, { router })));
  expect(ui.getByRole("tab", { name: "Activité", selected: true })).toBeTruthy();
  expect(ui.getByRole("link", { name: /Le retour/ }).getAttribute("href")).toBe("/publications/retour");
  expect(ui.queryByRole("switch")).toBeNull();
  fireEvent.click(ui.getByRole("button", { name: "Marquer comme lue" }));
  expect(writes).toEqual([["comicNotifications:markRead", { notificationId: "notice" }]]);

  await act(async () => fireEvent.click(ui.getByRole("tab", { name: "Séries suivies" })));
  expect(await ui.findByRole("switch", { name: "Autoriser les alertes de chapitre" })).toBeTruthy();
  expect(router.state.location.href).toBe("/notifications?vue=series");
  expect(ui.queryByRole("link", { name: /Le retour/ })).toBeNull();
  await act(async () => fireEvent.click(ui.getByRole("tab", { name: "Activité" })));
  expect(router.state.location.href).toBe("/notifications");
  await act(async () => router.navigate(followedSeriesLink));
  expect(ui.getByRole("tab", { name: "Séries suivies", selected: true })).toBeTruthy();
  expect(writes).toHaveLength(1);
});
