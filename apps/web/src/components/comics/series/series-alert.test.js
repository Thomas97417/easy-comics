import { expect, spyOn, test } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { act, fireEvent } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { createElement, useLayoutEffect } from "react";
import { ChapterEmails } from "@/components/settings/chapter-emails";
import { renderWithRouter, setupReaderTests } from "../reader/reader-test-utils";
import { SeriesHeader } from "./series-header";

setupReaderTests();

function client(overrides) {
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
      expect(getFunctionName(reference)).toBe("chapterAlerts:preferences");
      expect(args.seriesId === "mars" || args.seriesId === undefined).toBe(true);
      return {
        localQueryResult: () => prefs,
        onUpdate(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      };
    },
    async mutation(reference, args) {
      writes.push([getFunctionName(reference), args]);
      prefs = { ...prefs, ...args };
      for (const listener of listeners) listener();
    },
    writes,
  };
}

function header(convex, viewer = { liked: true, own: false }) {
  const series = { _id: "mars", title: "Mars", chapterCount: 1, likeCount: 1, viewCount: 4, viewer };
  return renderWithRouter(createElement(SeriesHeader, { series, chapters: [], hasMore: false }), convex);
}

test("la cloche d’une série suivie laisse choisir explicitement les e-mails", async () => {
  using layout = spyOn(effects, "useIsoLayoutEffect").mockImplementation(useLayoutEffect);
  const convex = client();
  const ui = header(convex);
  fireEvent.click(ui.getByRole("button", { name: /Alertes par e-mail de la série · désactivées/ }));
  const toggle = await ui.findByRole("switch", { name: "Me prévenir par e-mail" });
  expect(convex.writes).toEqual([]);
  await act(async () => fireEvent.click(toggle));
  expect(convex.writes).toEqual([["chapterAlerts:setSeries", { seriesId: "mars", subscribed: true }]]);
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  expect(ui.getByRole("link", { name: "Gérer toutes mes alertes" }).getAttribute("href")).toBe("/settings");
  await act(async () => ui.unmount());
});

test("l’interrupteur du profil met toutes les alertes en pause sans toucher aux séries", async () => {
  const convex = client({ subscribed: true });
  const ui = renderWithRouter(createElement(ChapterEmails), convex);
  const toggle = ui.getByRole("switch", { name: "Autoriser les alertes de chapitre" });
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  await act(async () => fireEvent.click(toggle));
  expect(convex.writes).toEqual([["chapterAlerts:setEnabled", { enabled: false }]]);
  expect(ui.getByText(/Alertes en pause/)).toBeTruthy();
  ui.unmount();
  const page = header(convex);
  expect(page.getByRole("button", { name: /Alertes par e-mail de la série · en pause/ })).toBeTruthy();
});

test("la cloche reste réservée aux lecteurs qui suivent la série", () => {
  for (const viewer of [{ liked: false, own: false }, { liked: true, own: true }]) {
    const ui = header(client(), viewer);
    expect(ui.queryByRole("button", { name: /Alertes par e-mail/ })).toBeNull();
    ui.unmount();
  }
});
