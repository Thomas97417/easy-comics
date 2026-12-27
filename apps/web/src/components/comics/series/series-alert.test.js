import { expect, test } from "bun:test";
import { act, fireEvent } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { createElement } from "react";
import { ChapterEmails } from "../notifications/chapter-emails";
import { renderWithRouter, setupReaderTests } from "../reader/reader-test-utils";
import { SeriesHeader } from "./series-header";

setupReaderTests();

function client(overrides, pages = [[]]) {
  window.PointerEvent ??= window.MouseEvent;
  let prefs = { enabled: true, subscribed: false, verified: true, ...overrides };
  const writes = [];
  const listeners = new Set();
  return {
    useAuth: () => ({ isAuthenticated: true, isLoading: false }),
    setAuth: (_, ready) => ready(true),
    clearAuth: () => {},
    watchQuery(reference, args) {
      if (getFunctionName(reference) === "comicReading:get") {
        return { localQueryResult: () => null, onUpdate: () => () => {} };
      }
      const list = getFunctionName(reference) === "chapterAlerts:followedSeries";
      if (!list) {
        expect(getFunctionName(reference)).toBe("chapterAlerts:preferences");
        expect(args.seriesId === "mars" || args.seriesId === undefined).toBe(true);
      }
      const index = Number(args.paginationOpts?.cursor ?? 0);
      return {
        localQueryResult: () => list
          ? { page: pages[index], isDone: index === pages.length - 1, continueCursor: String(index + 1) }
          : prefs,
        onUpdate(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      };
    },
    async mutation(reference, args) {
      writes.push([getFunctionName(reference), args]);
      if (args.seriesId) {
        pages = pages.map(page => page.map(row => row._id === args.seriesId ? { ...row, subscribed: args.subscribed } : row));
        if (args.seriesId === "mars") prefs = { ...prefs, subscribed: args.subscribed };
      } else {
        prefs = { ...prefs, ...args };
      }
      for (const listener of listeners) listener();
    },
    writes,
  };
}

function header(convex, viewer = { liked: false, followedSeries: true, own: false }) {
  const series = { _id: "mars", title: "Mars", chapterCount: 1, likeCount: 1, viewCount: 4, viewer };
  return renderWithRouter(createElement(SeriesHeader, { series, chapters: [], hasMore: false }), convex);
}

test("chaque clic sur la cloche bascule les alertes de la série sans ouvrir de panneau", async () => {
  const convex = client();
  const ui = header(convex);
  const bell = ui.getByRole("button", { name: "Alertes par e-mail de la série", pressed: false });
  expect(convex.writes).toEqual([]);
  await act(async () => fireEvent.click(bell));
  expect(convex.writes).toEqual([["chapterAlerts:setSeries", { seriesId: "mars", subscribed: true }]]);
  expect(bell.getAttribute("aria-pressed")).toBe("true");
  expect(ui.queryByRole("dialog")).toBeNull();
  expect(ui.queryByRole("switch", { name: "Me prévenir par e-mail" })).toBeNull();

  await act(async () => fireEvent.click(bell));
  expect(convex.writes).toHaveLength(2);
  expect(convex.writes[1]).toEqual(["chapterAlerts:setSeries", { seriesId: "mars", subscribed: false }]);
  expect(bell.getAttribute("aria-pressed")).toBe("false");
});

test("la cloche bloque l’activation pendant une pause ou sans adresse vérifiée", () => {
  for (const prefs of [{ enabled: false }, { verified: false }]) {
    const convex = client(prefs);
    const ui = header(convex);
    const bell = ui.getByRole("button", { name: /Alertes par e-mail/, pressed: false });
    expect(bell.disabled).toBe(true);
    fireEvent.click(bell);
    expect(convex.writes).toEqual([]);
    ui.unmount();
  }
});

test("les séries suivies se chargent par page et seule la cloche choisie change", async () => {
  const convex = client({}, [
    [],
    [{ _id: "mars", title: "Mars", creator: "Camille", subscribed: false }],
    [{ _id: "lune", title: "Lune", subscribed: true }, { _id: "ici", title: "Ici", own: true }],
  ]);
  const ui = renderWithRouter(createElement(ChapterEmails), convex);
  expect((await ui.findByRole("link", { name: /Mars/ })).getAttribute("href")).toBe("/series/mars");
  fireEvent.click(ui.getByRole("button", { name: "Afficher la suite" }));
  const moon = await ui.findByRole("button", { name: "Alertes par e-mail pour Lune", pressed: true });
  const mars = ui.getByRole("button", { name: "Alertes par e-mail pour Mars", pressed: false });
  expect(ui.queryByRole("button", { name: /pour Ici/ })).toBeNull();
  await act(async () => fireEvent.click(mars));
  expect(mars.getAttribute("aria-pressed")).toBe("true");
  expect(moon.getAttribute("aria-pressed")).toBe("true");
  await act(async () => fireEvent.click(moon));
  expect(moon.getAttribute("aria-pressed")).toBe("false");
  expect(convex.writes).toEqual([
    ["chapterAlerts:setSeries", { seriesId: "mars", subscribed: true }],
    ["chapterAlerts:setSeries", { seriesId: "lune", subscribed: false }],
  ]);
});

test("les notifications permettent de découvrir des séries en l’absence de suivi", () => {
  const ui = renderWithRouter(createElement(ChapterEmails), client());
  expect(ui.getByRole("link", { name: "Découvrir les séries" }).getAttribute("href")).toBe("/decouvrir?vue=series");
});

test("l’interrupteur général met toutes les alertes en pause sans toucher aux séries", async () => {
  const convex = client({ subscribed: true }, [[
    { _id: "mars", title: "Mars", subscribed: true },
    { _id: "lune", title: "Lune", subscribed: false },
  ]]);
  const ui = renderWithRouter(createElement(ChapterEmails), convex);
  const toggle = ui.getByRole("switch", { name: "Autoriser les alertes de chapitre" });
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  await act(async () => fireEvent.click(toggle));
  expect(convex.writes).toEqual([["chapterAlerts:setEnabled", { enabled: false }]]);
  expect(ui.getByText(/Alertes en pause/)).toBeTruthy();
  expect(ui.getByRole("button", { name: /pour Mars/, pressed: true })).toBeTruthy();
  expect(ui.getByRole("button", { name: /pour Lune/, pressed: false }).disabled).toBe(true);
  const page = header(convex);
  expect(page.getByRole("button", { name: /Alertes par e-mail de la série · en pause/, pressed: true })).toBeTruthy();
  await act(async () => fireEvent.click(toggle));
  expect(ui.getByRole("button", { name: /pour Lune/, pressed: false }).disabled).toBe(false);
  expect(ui.getByRole("button", { name: /pour Mars/, pressed: true })).toBeTruthy();
  expect(page.getByRole("button", { name: "Alertes par e-mail de la série", pressed: true })).toBeTruthy();
  expect(convex.writes[1]).toEqual(["chapterAlerts:setEnabled", { enabled: true }]);
});

test("la cloche reste réservée aux lecteurs qui suivent la série", () => {
  for (const viewer of [{ liked: true, followedSeries: false, own: false }, { followedSeries: true, own: true }]) {
    const ui = header(client(), viewer);
    expect(ui.queryByRole("button", { name: /Alertes par e-mail/ })).toBeNull();
    ui.unmount();
  }
});
