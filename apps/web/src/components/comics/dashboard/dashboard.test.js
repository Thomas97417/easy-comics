import { expect, test } from "bun:test";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterContextProvider } from "@tanstack/react-router";
import { fireEvent, render, within } from "@testing-library/react/pure";
import { ConvexProviderWithAuth } from "convex/react";
import { createElement } from "react";
import { byPeriod, emptyTotals } from "@my-better-t-app/backend/creator-metrics";
import { utcDay } from "@my-better-t-app/backend/time";
import { creatorReport, rate } from "@/lib/comic/creator-dashboard";
import { delayedPage, mockClient, project, series, setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";

setupProjectDom();

function data(today) {
  const first = {
    _id: "dune", title: "Dune", chapter: 1, series, allTime: 40, since: today - 9,
    daily: [{ day: today, views: 8 }],
    totals: byPeriod(() => ({ views: 8, started: 8, finished: 6, eligible: 6, continued: 3, stops: [0, 2] })),
  };
  const second = {
    _id: "orage", title: "Orage", chapter: 2, series, allTime: 50, since: today - 9,
    daily: [{ day: today - 9, views: 2 }],
    totals: byPeriod(days => days === 7 ? { ...emptyTotals(), stops: [] } :
      { views: 2, started: 2, finished: 0, eligible: 0, continued: 0, stops: [1] }),
  };
  return [first, second];
}

test("les taux sont pondérés par les lectures et distinguent un jour sans vue d’un jour non mesuré", () => {
  const follows = [byPeriod(days => days === 7 ? 1 : 3), byPeriod(() => 2)];
  const month = creatorReport(data(100), follows, 100, 30);
  expect(month.timeline).toHaveLength(30);
  expect(month.timeline[19]).toEqual({ day: 90, views: null });
  expect(month.timeline[20]).toEqual({ day: 91, views: 2 });
  expect(month.timeline[21]).toEqual({ day: 92, views: 0 });
  expect(month.series).toHaveLength(1);
  expect(month.series[0].totals).toEqual(month.totals);
  expect(month.totals).toEqual({ views: 10, started: 10, finished: 6, eligible: 6, continued: 3 });
  expect(month.newFollowers).toBe(5);
  const week = creatorReport(data(100), follows, 100, 7);
  expect(week.totals.views).toBe(8);
  expect(week.newFollowers).toBe(3);
  expect(week.allTime).toBe(90);
  expect(rate(0, 0)).toBe("—");
  expect(creatorReport([], [], 100, 90).timeline.every(day => day.views === null)).toBe(true);
});

async function mount(chapters, signedIn = true) {
  const { default: Dashboard } = await import("./dashboard");
  const root = createRootRoute();
  const paths = ["/mes-creations", "/series/$seriesId", "/publications/$publicationId", "/sign-in"];
  const router = createRouter({
    routeTree: root.addChildren(paths.map(path => createRoute({ path, getParentRoute: () => root }))),
    history: createMemoryHistory({ initialEntries: ["/mes-creations?statistiques=30"] }),
  });
  await router.load();
  const auth = { isAuthenticated: signedIn, isLoading: false, fetchAccessToken: async () => "test" };
  const page = delayedPage(), tail = delayedPage(), audience = delayedPage();
  page.resolve(chapters.slice(0, 1), chapters.length > 1 ? "tail" : "");
  tail.resolve(chapters.slice(1));
  audience.resolve([byPeriod(() => 4)]);
  const client = mockClient(signedIn ? project : null, { queries: {
    "comicViews:dashboard": page, "comicViews:dashboard:tail": tail, "comicViews:audience": audience,
  } });
  const app = period => createElement(RouterContextProvider, { router },
    createElement(ConvexProviderWithAuth, { client, useAuth: () => auth }, createElement(Dashboard, { period })));
  const ui = render(app(30));
  return { ui, app, page, audience };
}

test("le tableau consolide les pages de résultats, le classement et la courbe du filtre choisi", async () => {
  const { ui, app } = await mount(data(utcDay(Date.now())));
  const slider = await ui.findByRole("slider", { name: "Vues par jour" });
  expect(slider.getAttribute("aria-valuetext")).toContain("8 vues");
  fireEvent.input(slider, { target: { value: "20" } });
  expect(slider.getAttribute("aria-valuetext")).toContain("2 vues");
  expect(ui.getByText("6 sur 10 lectures")).toBeTruthy();
  expect(ui.getByText("3 sur 6 fins avec suite")).toBeTruthy();
  expect(ui.getByText("Page 2")).toBeTruthy();
  expect(ui.getByRole("link", { name: series.title }).getAttribute("href")).toBe("/series/dragon");
  const links = () => within(ui.getByRole("region", { name: "Chapitres" })).getAllByRole("link");
  expect(links()[0].getAttribute("href")).toBe("/publications/dune");
  fireEvent.click(ui.getByRole("button", { name: "Depuis publication" }));
  expect(links()[0].getAttribute("href")).toBe("/publications/orage");
  expect(ui.getByRole("link", { name: "90 jours" }).getAttribute("href")).toBe("/mes-creations?statistiques=90");
  ui.rerender(app(7));
  expect(ui.getByRole("slider").getAttribute("max")).toBe("6");
  expect(ui.getByText("6 sur 8 lectures")).toBeTruthy();
});

test("un créateur sans publication retrouve ses projets et ses nouveaux abonnés", async () => {
  const { ui } = await mount([]);
  expect(await ui.findByText("Aucun chapitre en ligne")).toBeTruthy();
  expect(ui.getByText("4")).toBeTruthy();
  expect(ui.queryByRole("slider")).toBeNull();
});

test("les statistiques privées ne sont pas demandées en visite anonyme", async () => {
  const { ui, page, audience } = await mount([], false);
  expect(await ui.findByRole("link", { name: "Se connecter" })).toBeTruthy();
  expect(page.listeners.size + audience.listeners.size).toBe(0);
});
