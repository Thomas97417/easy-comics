import { expect, spyOn, test } from "bun:test";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, within } from "@testing-library/react/pure";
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
    _id: "orage", title: "Orage", chapter: 2, series, webtoon: true, allTime: 50, since: today - 9,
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
  expect(month.timeline[19]).toEqual({ day: 90, views: null, comics: null, webtoons: null });
  expect(month.timeline[20]).toEqual({ day: 91, views: 2, comics: 0, webtoons: 2 });
  expect(month.timeline[21]).toEqual({ day: 92, views: 0, comics: 0, webtoons: 0 });
  expect(month.timeline[29]).toEqual({ day: 100, views: 8, comics: 8, webtoons: 0 });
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

async function mount(chapters, signedIn = true, page = delayedPage()) {
  // JSDOM ne calcule pas les dimensions du conteneur réactif de Recharts.
  const bounds = window.HTMLElement.prototype.getBoundingClientRect;
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    return this.classList.contains("recharts-responsive-container")
      ? new window.DOMRect(0, 0, 780, 256) : bounds.call(this);
  };
  const { Route } = await import("@/routes/mes-creations");
  const root = createRootRoute();
  const creations = Route.update({ id: "/mes-creations", path: "/mes-creations", getParentRoute: () => root });
  const paths = ["/series/$seriesId", "/publications/$publicationId", "/sign-in"];
  const router = createRouter({
    routeTree: root.addChildren([creations, ...paths.map(path => createRoute({ path, getParentRoute: () => root }))]),
    history: createMemoryHistory({ initialEntries: ["/mes-creations?statistiques=30"] }),
  });
  await router.load();
  const auth = { isAuthenticated: signedIn, isLoading: false, fetchAccessToken: async () => "test" };
  const tail = delayedPage(), audience = delayedPage();
  if (chapters) {
    page.resolve(chapters.slice(0, 1), chapters.length > 1 ? "tail" : "");
    tail.resolve(chapters.slice(1));
  }
  audience.resolve([byPeriod(() => 4)]);
  const client = mockClient(signedIn ? project : null, { queries: {
    "comicViews:dashboard": page, "comicViews:dashboard:tail": tail, "comicViews:audience": audience,
  } });
  const ui = render(createElement(ConvexProviderWithAuth, { client, useAuth: () => auth }, createElement(RouterProvider, { router })));
  const changePeriod = days => act(async () => fireEvent.click(ui.getByRole("link", { name: `${days} jours` })));
  return { ui, changePeriod, page, audience };
}

test("dès la première ouverture, l’en-tête reste utilisable au-dessus des squelettes des statistiques", async () => {
  const { ui, changePeriod, page } = await mount();
  const title = ui.getByRole("heading", { level: 1, name: "Tableau de bord" });
  expect(ui.getByRole("link", { name: "Mes créations" }).getAttribute("href")).toBe("/mes-creations");
  expect(ui.getByRole("link", { name: "30 jours", current: "page" })).toBeTruthy();
  const loading = ui.getByRole("status");
  expect(loading.textContent).toContain("Chargement des statistiques");
  const metrics = loading.querySelectorAll("dl > div");
  expect(metrics).toHaveLength(4);
  for (const metric of metrics) expect(metric.querySelector('[data-slot="skeleton"]')).toBeTruthy();
  expect(loading.querySelector('[data-slot="card-content"] [data-slot="skeleton"]')).toBeTruthy();
  expect(ui.container.querySelector('header [data-slot="skeleton"]')).toBeNull();
  await changePeriod(7);
  expect(ui.getByRole("link", { name: "7 jours", current: "page" })).toBeTruthy();
  expect(ui.getByRole("status").querySelector('[data-slot="skeleton"]')).toBeTruthy();
  await act(async () => page.resolve(data(utcDay(Date.now()))));
  expect(await ui.findByText("6 sur 8 lectures")).toBeTruthy();
  await ui.findByRole("application", { name: "Vues par jour" });
  expect(ui.container.querySelector('[data-slot="skeleton"]')).toBeNull();
  expect(ui.getByRole("heading", { level: 1 })).toBe(title);
});

test("le tableau consolide les pages de résultats, le classement et la courbe du filtre choisi", async () => {
  const { ui, changePeriod } = await mount(data(utcDay(Date.now())));
  const area = within(await ui.findByRole("region", { name: "Évolution des vues" }));
  await area.findByRole("application", { name: "Vues par jour" });
  expect(await area.findByText("BD et mangas")).toBeTruthy();
  expect(area.getByText("Webtoons")).toBeTruthy();
  expect(area.getByText(/La zone grisée/)).toBeTruthy();
  expect(ui.getByText("6 sur 10 lectures")).toBeTruthy();
  expect(ui.getByText("3 sur 6 fins avec suite")).toBeTruthy();
  expect(ui.getByText("Page 2")).toBeTruthy();
  expect(ui.getByRole("link", { name: series.title }).getAttribute("href")).toBe("/series/dragon");
  const links = () => within(ui.getByRole("region", { name: "Chapitres" })).getAllByRole("link");
  expect(links()[0].getAttribute("href")).toBe("/publications/dune");
  fireEvent.click(ui.getByRole("button", { name: "Depuis publication" }));
  expect(links()[0].getAttribute("href")).toBe("/publications/orage");
  expect(ui.getByRole("link", { name: "90 jours" }).getAttribute("href")).toBe("/mes-creations?statistiques=90");
  await changePeriod(7);
  expect(area.queryByText(/La zone grisée/)).toBeNull();
  expect(area.getByRole("application", { name: "Vues par jour" })).toBeTruthy();
  expect(ui.getByText("6 sur 8 lectures")).toBeTruthy();
});

test("le filtre de format porte seulement sur la courbe et reste actif au changement de période", async () => {
  const today = utcDay(Date.now());
  const chapters = data(today);
  const { ui, changePeriod } = await mount(chapters);
  const area = within(await ui.findByRole("region", { name: "Évolution des vues" }));
  const chart = await area.findByRole("application", { name: "Vues par jour" });
  fireEvent.focus(chart);
  expect(await area.findByText("Avant le début du suivi")).toBeTruthy();
  fireEvent.click(area.getByRole("combobox", { name: "Format des publications" }));
  const option = await ui.findByRole("option", { name: "Webtoons" });
  fireEvent.pointerDown(option);
  fireEvent.click(option);
  expect(area.getByRole("combobox").textContent).toContain("Webtoons");
  expect(area.queryAllByText("BD et mangas")).toHaveLength(0);
  expect(ui.getByText("6 sur 10 lectures")).toBeTruthy();
  await changePeriod(7);
  expect(area.getByRole("combobox").textContent).toContain("Webtoons");
});

test("les flèches parcourent les jours avec le total exact et le détail des deux formats", async () => {
  const today = utcDay(Date.now());
  const chapters = data(today);
  chapters[0].daily = [{ day: today - 29, views: 8 }];
  chapters[1].daily = [{ day: today - 29, views: 2 }];
  for (const chapter of chapters) chapter.since = today - 29;
  const { ui } = await mount(chapters);
  const chart = await ui.findByRole("application", { name: "Vues par jour" });
  fireEvent.focus(chart);
  const info = within(await ui.findByRole("status"));
  expect(info.getByText("10 vues")).toBeTruthy();
  expect(info.getByText("8")).toBeTruthy();
  expect(info.getByText("2")).toBeTruthy();
  fireEvent.keyDown(chart, { key: "ArrowRight" });
  expect(await info.findByText("0 vue")).toBeTruthy();
});

test("les vues historiques seules gardent le message d’attente, sans courbe ni sélecteur de format", async () => {
  const chapters = data(utcDay(Date.now())).map(item => ({ ...item, since: undefined, daily: [],
    totals: byPeriod(() => ({ ...emptyTotals(), stops: [] })) }));
  const { ui } = await mount(chapters);
  expect(await ui.findByText("En attente des premières vues")).toBeTruthy();
  expect(ui.queryByRole("application")).toBeNull();
  expect(ui.queryByRole("combobox", { name: "Format des publications" })).toBeNull();
});

test("un créateur sans publication retrouve ses projets et ses nouveaux abonnés", async () => {
  const { ui } = await mount([]);
  expect(await ui.findByText("Aucun chapitre en ligne")).toBeTruthy();
  expect(ui.container.querySelector('[data-slot="skeleton"]')).toBeNull();
  expect(ui.getByText("4")).toBeTruthy();
  expect(ui.queryByRole("application")).toBeNull();
});

test("les statistiques privées ne sont pas demandées en visite anonyme", async () => {
  const { ui, page, audience } = await mount([], false);
  expect(await ui.findByRole("link", { name: "Se connecter" })).toBeTruthy();
  expect(page.listeners.size + audience.listeners.size).toBe(0);
});

test("une panne des statistiques laisse la navigation accessible et le chargement peut être relancé", async () => {
  const page = delayedPage();
  const localResult = page.localQueryResult;
  page.localQueryResult = () => { throw new Error("Statistiques indisponibles"); };
  const log = spyOn(console, "error").mockImplementation(() => {});
  try {
    const { ui } = await mount(data(utcDay(Date.now())), true, page);
    const retry = await ui.findByRole("button", { name: "Réessayer" });
    expect(ui.container.querySelector('[data-slot="skeleton"]')).toBeNull();
    expect(ui.getByRole("link", { name: "Mes créations" }).getAttribute("href")).toBe("/mes-creations");
    page.localQueryResult = localResult;
    fireEvent.click(retry);
    expect(await ui.findByRole("application", { name: "Vues par jour" })).toBeTruthy();
  } finally {
    log.mockRestore();
  }
});
