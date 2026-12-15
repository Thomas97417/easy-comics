import { expect, test } from "bun:test";
import { act, fireEvent } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { createElement, useState } from "react";
import { renderReader, renderWithRouter, setupReaderTests } from "./reader-test-utils";
import { SeriesReadLink } from "./series-read-link";

setupReaderTests();

const pages = ["1", "2", "3", "4"];
const series = { _id: "album", chapterCount: 2 };
const chapters = [1, 2].map((chapter) => ({ _id: `ch${chapter}`, series: { ...series, chapter }, pageCount: 4 }));

function readerClient(account) {
  const listeners = new Set();
  const writes = [];
  let setConnected;
  return {
    useAuth() {
      const [isAuthenticated, setAuthenticated] = useState(true);
      setConnected = setAuthenticated;
      return { isAuthenticated, isLoading: false };
    },
    connect: (connected) => act(() => setConnected(connected)),
    setAuth: (_, ready) => ready(true),
    clearAuth: () => {},
    watchQuery(reference, args) {
      expect(getFunctionName(reference)).toBe("comicReading:get");
      expect(args.targetId).toBe("album");
      return {
        localQueryResult: () => account,
        onUpdate(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      };
    },
    async mutation(reference, args) {
      writes.push([getFunctionName(reference), args]);
    },
    receive(value) {
      account = value;
      act(() => { for (const listener of listeners) listener(); });
    },
    writes,
  };
}

test("un autre appareil retrouve le chapitre, la page, le zoom et la position sans modifier la lecture invitée", () => {
  const guest = renderReader(pages, "album", "ch2");
  guest.click("Double page");
  guest.key("End");
  guest.unmount();
  const local = { ...window.localStorage };
  let height = 1000;
  Object.defineProperties(window.HTMLElement.prototype, {
    clientWidth: { get: () => 600 }, scrollWidth: { get: () => 900 },
    clientHeight: { get: () => 500 }, scrollHeight: { get: () => 4 * height },
    offsetHeight: { get: () => height }, offsetTop: { get() { return Number(this.dataset.page ?? 0) * height; } },
  });
  const first = readerClient({ userId: "alice", mode: null, progress: null });
  const reader = renderReader(pages, "album", "ch2", first);
  expect(reader.images()).toEqual(["1"]);
  reader.click("Défilement");
  reader.click("Zoom avant");
  fireEvent.scroll(reader.view, { target: { scrollTop: 1400, scrollLeft: 120 } });
  reader.unmount();
  expect(first.writes).toContainEqual(["comicReading:setMode", { expectedUserId: "alice", mode: "scroll" }]);
  const progress = { publicationId: "ch2", index: 1, mode: "scroll", x: 0.4, y: 0.4, zoom: 125 };
  expect(first.writes.at(-1)).toEqual(["comicReading:save", { expectedUserId: "alice", progress }]);
  expect({ ...window.localStorage }).toEqual(local);

  window.localStorage.clear();
  height = 700;
  const second = readerClient({ userId: "alice", mode: "scroll", progress });
  const detail = renderWithRouter(createElement(SeriesReadLink, { series, chapters, hasMore: false }), second);
  const link = detail.getByRole("link", { name: /Reprendre la lecture Chapitre 2 · Page 2 sur 4/ });
  expect(link.getAttribute("href")).toBe("/publications/ch2");
  detail.unmount();
  const back = renderReader(pages, "album", "ch2", second);
  expect(back.getByRole("button", { name: "Défilement" }).getAttribute("aria-pressed")).toBe("true");
  expect(back.getByRole("button", { name: "Réinitialiser le zoom" }).textContent).toBe("125 %");
  expect(back.view.scrollTop).toBe(980);
  expect(back.view.scrollLeft).toBe(120);
  expect(second.writes).toEqual([]);
  expect(window.localStorage.length).toBe(0);
});

test("sur un autre appareil la suite commence à la page 1 dans le mode choisi, sans le zoom du chapitre terminé", () => {
  const client = readerClient({
    userId: "alice", mode: "spread", completedThrough: 1,
    progress: { publicationId: "ch1", index: 3, mode: "spread", x: 1, y: 0.6, zoom: 200 },
  });
  const reader = renderReader(pages, "album", "ch2", client, { chapter: 2 });
  expect(reader.images()).toEqual(["1", "2"]);
  expect(reader.getByRole("button", { name: "Réinitialiser le zoom" }).textContent).toBe("100 %");
  expect(client.writes.at(-1)).toMatchObject(["comicReading:save", {
    expectedUserId: "alice", progress: { publicationId: "ch2", mode: "spread", index: 0, y: 0 },
  }]);
});

test("la reprise attend la réponse du compte et ne déplace pas une lecture active", () => {
  const client = readerClient();
  const reader = renderReader(pages, "album", "ch1", client);
  expect(client.writes).toEqual([]);
  expect(window.localStorage.length).toBe(0);
  const progress = { publicationId: "ch1", index: 2, mode: "page", x: 0.5, y: 0, zoom: 100 };
  client.receive({ userId: "alice", mode: "page", progress });
  expect(reader.images()).toEqual(["3"]);
  client.receive({ userId: "alice", mode: "spread", progress: { ...progress, index: 0, mode: "spread" } });
  expect(reader.images()).toEqual(["3"]);
  reader.key("f");
  reader.key("Escape");
  expect(client.writes).toEqual([]);
  client.receive({ userId: "bob", mode: "spread", progress: null });
  expect(reader.images()).toEqual(["1", "2"]);
  expect(client.writes).toEqual([]);
  reader.key("ArrowRight");
  expect(client.writes).toHaveLength(1);
  expect(client.writes[0][1].expectedUserId).toBe("bob");
  expect(window.localStorage.length).toBe(0);
});

test("se déconnecter sur un autre chapitre conserve le marque-page invité jusqu’au premier geste", () => {
  const guest = renderReader(pages, "album", "ch1");
  guest.click("Double page");
  guest.key("End");
  guest.unmount();
  const local = { ...window.localStorage };
  const progress = { publicationId: "ch2", index: 1, mode: "page", x: 0.5, y: 0, zoom: 100 };
  const client = readerClient({ userId: "alice", mode: "page", progress });
  const reader = renderReader(pages, "album", "ch2", client);
  expect(reader.images()).toEqual(["2"]);
  client.connect(false);
  expect(reader.images()).toEqual(["1", "2"]);
  expect({ ...window.localStorage }).toEqual(local);
  reader.key("ArrowRight");
  expect(JSON.parse(window.localStorage.getItem("trame:reading:series:album"))).toMatchObject({
    publicationId: "ch2", index: 2, mode: "spread",
  });
  client.connect(true);
  expect(reader.images()).toEqual(["2"]);
  expect(client.writes).toEqual([]);
});
