import { expect, test } from "bun:test";
import { act, fireEvent, waitFor } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { createElement } from "react";
import { ContinueReading } from "@/components/landing/continue-reading";
import { saveProgress, seriesProgressKey } from "@/lib/comic/reading-progress";
import { renderReader, renderWithRouter, setupReaderTests } from "./reader-test-utils";
import { SeriesReadLink } from "./series-read-link";

setupReaderTests();

const series = { _id: "album", chapterCount: 2, latestChapter: 2 };
const key = seriesProgressKey(series._id);
const original = { publicationId: "ch1", index: 3, mode: "scroll", x: 0.6, y: 0.2, zoom: 150 };
const card = {
  seriesId: "album", title: "L’envol", cover: null, publicationId: "ch1",
  chapterTitle: "Le début", chapter: 1, chapterCount: 2, pageCount: 6,
};

function publicChapters() {
  const listeners = new Set();
  const entries = [card];
  let additions = [];
  return {
    watchQuery(query, args) {
      expect(getFunctionName(query)).toBe("comicReading:chapters");
      if (args.after) expect(args).toEqual({ publicationIds: [], after: [{ seriesId: "album", chapter: 2 }] });
      return {
        localQueryResult: () => args.after ? additions : entries,
        onUpdate(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      };
    },
    publish() {
      additions = [{ ...card, chapter: 3, publicationId: "ch3", chapterCount: 3 }];
      act(() => { for (const listener of listeners) listener(); });
    },
  };
}

function saved() {
  return JSON.parse(window.localStorage.getItem(key));
}

function showPage(reader, bottom = 500, right = 600) {
  const image = reader.view.querySelector("[data-page]:last-child img");
  Object.defineProperties(image, { complete: { value: true }, naturalWidth: { value: 600 }, naturalHeight: { value: 500 } });
  reader.view.getBoundingClientRect = () => ({ top: 0, bottom: 500, left: 0, right: 600 });
  image.getBoundingClientRect = () => ({ bottom: bottom - reader.view.scrollTop, right: right - reader.view.scrollLeft });
  fireEvent.load(image);
  fireEvent.scroll(window);
}

test("une fin invitée est envoyée avant le chapitre suivant, même quand la première vue attend le serveur", async () => {
  const original = globalThis.IntersectionObserver;
  const observers = new Map();
  globalThis.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(image) {
      this.image = image;
      observers.set(image, () => this.callback([{ isIntersecting: true, intersectionRatio: 1 }]));
    }
    disconnect() { observers.delete(this.image); }
  };
  const writes = [];
  const delayed = Promise.withResolvers();
  const client = {
    mutation(reference, args) {
      expect(getFunctionName(reference)).toBe("comicViews:record");
      writes.push(args);
      return writes.length === 1 ? delayed.promise : Promise.resolve(null);
    },
  };
  try {
    const reader = renderReader(["1", "2"], "album", "ep2", client,
      { chapter: 2, previousChapter: { _id: "ep1", title: "Début" } });
    showPage(reader);
    observers.get(reader.view.querySelector("img"))();
    await waitFor(() => expect(writes).toHaveLength(1));
    const { visitorKey, previous } = writes[0];
    expect(previous.publicationId).toBe("ep1");
    expect(previous.visitorKey).not.toBe(visitorKey);
    expect(writes[0].page).toBe(0);
    reader.key("ArrowRight");
    showPage(reader);
    expect(writes[1]).toEqual({ visitorKey, publicationId: "ep2", page: 1, finished: true });
    reader.unmount();
    const next = renderReader(["1"], "album", "ep3", client,
      { chapter: 3, previousChapter: { _id: "ep2", title: "Milieu" } });
    showPage(next);
    observers.get(next.view.querySelector("img"))();
    await waitFor(() => expect(writes).toHaveLength(3));
    expect(writes[2].previous).toEqual({ publicationId: "ep2", visitorKey });
    expect(writes[2].finished).toBe(true);
  } finally {
    delayed.resolve(null);
    globalThis.IntersectionObserver = original;
  }
});

test("la reprise invitée passe au chapitre disponible sans le signaler comme une nouveauté", () => {
  const first = renderReader(["1", "2"], "album", "ch1", undefined, { nextChapter: { _id: "ch2", title: "Suite" } });
  first.key("ArrowRight");
  expect(saved().completedThrough).toBeNull();
  showPage(first);
  expect(first.images()).toEqual(["2"]);
  expect(saved()).toMatchObject({ completedThrough: 1, nextWasAvailable: true });
  first.unmount();

  const cards = [{ ...card, chapter: 2, publicationId: "ch2", pageCount: 3 }];
  const client = {
    watchQuery(query, args) {
      expect(getFunctionName(query)).toBe("comicReading:chapters");
      expect(args).toEqual({ publicationIds: [], after: [{ seriesId: "album", chapter: 1 }] });
      return { localQueryResult: () => cards, onUpdate: () => () => {} };
    },
  };
  const home = renderWithRouter(createElement(ContinueReading), client);
  expect(home.queryByText("Nouveau")).toBeNull();
  const link = home.getByRole("link", { name: /Reprendre L’envol, Chapitre 2 sur 2, Page 1 sur 3/ });
  expect(link.getAttribute("href")).toBe("/publications/ch2");
  expect(home.queryByRole("progressbar")).toBeNull();
  expect(link.textContent).toContain("Ch. 2/2 · p. 1");
  home.unmount();

  const detail = renderWithRouter(createElement(SeriesReadLink, { series, chapters: [], hasMore: true }), client);
  expect(detail.getByRole("link", { name: /Lire la suite Chapitre 2 · Page 1 sur 3/ }).getAttribute("href"))
    .toBe("/publications/ch2");
  detail.unmount();
  const second = renderReader(["A", "B", "C"], "album", "ch2", undefined, { chapter: 2 });
  expect(second.images()).toEqual(["A"]);
  second.key("ArrowRight");
  expect(saved()).toMatchObject({ publicationId: "ch2", index: 1, completedThrough: null });
});

test("une dernière page indisponible ne fait pas avancer au chapitre suivant", () => {
  const reader = renderReader(["1"], "album", "ch1", undefined, { nextChapter: { _id: "ch2", title: "Suite" } });
  fireEvent.error(reader.getByRole("img"));
  fireEvent.scroll(window);
  expect(saved().completedThrough).toBeNull();
});

test("une page chargée en arrière-plan ne termine pas le chapitre avant de devenir visible", () => {
  const reader = renderReader(["1", "2"]);
  reader.key("ArrowRight");
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
  showPage(reader);
  expect(saved().completedThrough).toBeNull();
  Object.defineProperty(document, "visibilityState", { value: "visible" });
  fireEvent(document, new window.Event("visibilitychange"));
  expect(saved().completedThrough).toBe(1);
});

test("en défilement, il faut atteindre le bas de la dernière planche même si elle est seule", () => {
  const reader = renderReader(["1"]);
  reader.click("Pleine largeur");
  showPage(reader, 1250);
  expect(saved().completedThrough).toBeNull();
  fireEvent.scroll(reader.view, { target: { scrollTop: 750 } });
  expect(saved().completedThrough).toBe(1);
});

test("la double page finale termine la série et le premier inédit la fait réapparaître", () => {
  const reader = renderReader(["1", "2", "3", "4"], "album", "ch2", undefined, { chapter: 2 });
  reader.click("Double page");
  reader.key("ArrowRight");
  expect(saved().completedThrough).toBeNull();
  showPage(reader);
  expect(saved()).toMatchObject({ index: 2, publicationId: "ch2", completedThrough: 2 });
  reader.unmount();
  const client = publicChapters();
  const home = renderWithRouter(createElement(ContinueReading), client);
  expect(home.queryByRole("region", { name: "Reprendre la lecture" })).toBeNull();
  act(() => saveProgress(key, { ...original, index: 4 }, 1));
  expect(home.queryByRole("link")).toBeNull();
  client.publish();
  expect(home.getByText("Nouveau")).toBeTruthy();
  const resume = home.getByRole("link", { name: /Nouveau chapitre, Chapitre 3 sur 3, Page 1 sur 6/ });
  expect(resume.getAttribute("href")).toBe("/publications/ch3");
  expect(home.queryByRole("button")).toBeNull();
  home.unmount();
  const detail = renderWithRouter(createElement(SeriesReadLink, {
    series: { ...series, chapterCount: 3, latestChapter: 3 }, chapters: [], hasMore: true,
  }), client);
  expect(detail.getByRole("link", { name: /Lire la suite Chapitre 3/ }).getAttribute("href")).toBe("/publications/ch3");
  expect(detail.queryByRole("button")).toBeNull();
  detail.unmount();
  saveProgress(key, { ...original, publicationId: "ch3", index: 1 }, 3);
  expect(saved().completedThrough).toBeNull();
});

test("le dernier coin d’une page agrandie déclenche la synchronisation du compte seul", () => {
  saveProgress(key, original, 1);
  const local = window.localStorage.getItem(key);
  const writes = [];
  const data = { userId: "alice", mode: "page", progress: null };
  const client = {
    useAuth: () => ({ isAuthenticated: true, isLoading: false }),
    setAuth: (_, ready) => ready(true),
    clearAuth: () => {},
    watchQuery: () => ({ localQueryResult: () => data, onUpdate: () => () => {} }),
    async mutation(reference, args) { writes.push([getFunctionName(reference), args]); },
  };
  const reader = renderReader(["1", "2"], "album", "ch2", client, { chapter: 2 });
  reader.key("ArrowRight");
  Object.defineProperties(reader.view, {
    clientWidth: { value: 600 }, scrollWidth: { value: 700 },
    clientHeight: { value: 500 }, scrollHeight: { value: 500 },
  });
  reader.click("Zoom avant");
  showPage(reader, 500, 700);
  expect(writes.some(([, args]) => args.reachedEnd)).toBe(false);
  fireEvent.scroll(reader.view, { target: { scrollLeft: 100 } });
  expect(writes.at(-1)).toMatchObject(["comicReading:save", {
    expectedUserId: "alice", progress: { publicationId: "ch2", index: 1 }, reachedEnd: true,
  }]);
  expect(window.localStorage.getItem(key)).toBe(local);
});

test("un chapitre de plusieurs tranches courtes tient sur un seul écran et se termine sans défilement", () => {
  const reader = renderReader(["1", "2"], "album", "ep1", undefined, { webtoon: true });
  const last = reader.view.querySelector('[data-page="1"]');
  Object.defineProperties(last, { offsetTop: { value: 200 }, offsetHeight: { value: 250 } });
  expect(saved().completedThrough).toBeNull();
  showPage(reader, 450);
  expect(saved()).toMatchObject({ publicationId: "ep1", index: 1, mode: "scroll", y: -0.8, completedThrough: 1 });
});

test("relire un chapitre fini repart en haut tandis qu’une lecture interrompue garde sa position", () => {
  const progress = { ...original, publicationId: "ep1", index: 1 };
  saveProgress(key, progress, 1);
  const started = renderReader(["1", "2"], "album", "ep1", undefined, { webtoon: true });
  expect(saved()).toMatchObject({ index: 1, zoom: 150, completedThrough: null });
  started.unmount();
  saveProgress(key, progress, 1, true);
  const replay = renderReader(["1", "2"], "album", "ep1", undefined, { webtoon: true });
  expect(saved()).toMatchObject({ index: 0, zoom: 100, completedThrough: 1 });
  replay.unmount();
});
