import { expect, test } from "bun:test";
import { RouterContextProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, renderHook, within } from "@testing-library/react/pure";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { parseSeriesTags } from "@/lib/comic/series-sort";
import { RecentChapterCard, SeriesCard } from "../comic-cards";
import { DiscoverCatalog } from "./discover-catalog";
import { DiscoverFeature } from "./discover-feature";
import { DiscoverSeriesCard } from "./discover-series-card";
import { useSeriesCatalog } from "./use-series-catalog";

const series = { _id: "mars", title: "Mars", cover: null, genre: "Science-fiction", likeCount: 1, chapterCount: 2, viewCount: 0 };
const creator = { _id: "alice", name: "Alice" };
const publishedAt = Date.UTC(2026, 1, 3);

function catalogRouter(search = "?vue=series") {
  const root = createRootRoute();
  const paths = ["/decouvrir", "/series/$seriesId", "/publications/$publicationId", "/createurs/$creatorId"];
  return createRouter({
    routeTree: root.addChildren(paths.map((path) => createRoute({ path, getParentRoute: () => root }))),
    history: createMemoryHistory({ initialEntries: [`/decouvrir${search}`] }),
  });
}

function withDom(run) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:3001/decouvrir?vue=series" });
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement });
  try {
    run();
  } finally {
    cleanup();
    dom.window.close();
    Object.assign(globalThis, previous);
  }
}

test("le carrousel attend les dimensions avant d’afficher une couverture verticale avec son fond flouté", () => {
  withDom(() => {
    const item = { ...series, webtoon: true, cover: "portrait.webp" };
    const { container } = render(createElement(RouterContextProvider, { router: catalogRouter() },
      createElement(DiscoverFeature, { items: [item], activeItem: item })));
    const image = within(container).getByAltText("Couverture de « Mars »");
    expect(image.classList.contains("invisible")).toBe(true);

    Object.defineProperties(image, { naturalWidth: { value: 600 }, naturalHeight: { value: 800 } });
    fireEvent.load(image);
    expect(image.classList.contains("invisible")).toBe(false);
    expect(image.classList.contains("object-contain")).toBe(true);
    const backdrop = container.querySelector("img[aria-hidden=true]");
    expect(backdrop.src).toBe(image.src);
    expect(backdrop.classList.contains("blur-xl")).toBe(true);
  });
});

test("le texte et la couverture changent ensemble dès que l’image de l’autre onglet est prête", () => {
  withDom(() => {
    const router = catalogRouter();
    const feature = (item) => createElement(RouterContextProvider, { router },
      createElement(DiscoverFeature, { items: item ? [item] : [], activeItem: item, series: !!item?.chapterCount }));
    const { container, rerender } = render(feature({ ...series, cover: "mars.webp" }));
    function loadCover(title) {
      const image = within(container).getByAltText(`Couverture de « ${title} »`);
      Object.defineProperties(image, { naturalWidth: { value: 600 }, naturalHeight: { value: 800 } });
      fireEvent.load(image);
      return image;
    }

    const first = loadCover("Mars");
    const firstTitle = within(container).getByRole("heading", { name: "Mars" });
    rerender(feature());
    expect(first.closest("[inert]")).toBeTruthy();
    expect(firstTitle.closest("[inert]")).toBe(first.closest("[inert]"));
    rerender(feature({ _id: "lune", title: "Lune", cover: "lune.webp", pageCount: 4, likeCount: 0, commentCount: 0 }));
    expect(first.isConnected).toBe(true);
    expect(first.closest(".invisible")).toBeNull();
    expect(container.querySelector(".discover-feature-enter")).toBeNull();
    expect(within(container).queryByRole("heading", { name: "Lune" })).toBeNull();
    const next = loadCover("Lune");
    const incoming = next.closest(".discover-feature-enter");
    expect(firstTitle.closest(".discover-copy-leave")).toBeTruthy();
    const title = within(incoming).getByRole("heading", { name: "Lune" });
    expect(title.closest(".discover-copy-enter")).toBeTruthy();
    expect(within(incoming).getByRole("link", { name: /Lire le chapitre/ })).toBeTruthy();
    expect(container.querySelectorAll("img.blur-xl")).toHaveLength(2);
    fireEvent.animationEnd(title.closest(".discover-copy-enter"));
    expect(firstTitle.isConnected).toBe(true);
    fireEvent.animationEnd(incoming);
    expect(first.isConnected).toBe(false);
    expect(firstTitle.isConnected).toBe(false);
    expect(next.isConnected).toBe(true);
  });
});

test("une couverture horizontale déjà en cache remplit le cadre dès le premier affichage", () => {
  withDom(() => {
    Object.defineProperties(window.HTMLImageElement.prototype, {
      naturalWidth: { value: 1600 }, naturalHeight: { value: 900 },
    });
    const item = { ...series, cover: "paysage.webp" };
    const { container } = render(createElement(RouterContextProvider, { router: catalogRouter() },
      createElement(DiscoverFeature, { items: [item], activeItem: item })));
    const image = within(container).getByAltText("Couverture de « Mars »");
    expect(image.classList.contains("invisible")).toBe(false);
    expect(image.classList.contains("object-cover")).toBe(true);
    expect(container.querySelector("img[aria-hidden=true]")).toBeNull();
  });
});

test("le carrousel regroupe les trois statistiques et affiche le format de la série à côté de l’auteur", () => {
  withDom(() => {
    const router = catalogRouter();
    const feature = (item) => createElement(RouterContextProvider, { router },
      createElement(DiscoverFeature, { items: [item], activeItem: item }));
    const { container, rerender } = render(feature({ ...series, creator, webtoon: true }));
    const ui = within(container);
    const stats = ui.getByRole("heading", { name: series.title }).nextElementSibling;
    expect(within(stats).getAllByTitle(/./).map((counter) => counter.title)).toEqual([
      "2 chapitres", "0 vue", "1 mention J’aime",
    ]);
    const details = within(stats.nextElementSibling);
    expect(details.getByRole("link", { name: creator.name })).toBeTruthy();
    expect(details.getByText("Webtoon")).toBeTruthy();
    expect(details.queryByText("2 chapitres")).toBeNull();
    rerender(feature({ ...series, creator }));
    expect(details.getByText("Planches")).toBeTruthy();
  });
});

test("le carrousel conserve le numéro et la série du chapitre avec les vues, les mentions J’aime et les commentaires", () => {
  withDom(() => {
    const chapter = {
      _id: "voyage", title: "Le voyage", creator, cover: null, pageCount: 4,
      series: { _id: series._id, title: series.title, chapter: 2 },
      viewCount: 1_234, likeCount: 2, commentCount: 0,
    };
    const { container } = render(createElement(RouterContextProvider, { router: catalogRouter("") },
      createElement(DiscoverFeature, { items: [chapter], activeItem: chapter })));
    const ui = within(container);
    const chapterLink = ui.getByRole("link", { name: "Chapitre 2 · Mars" });
    expect(chapterLink.getAttribute("href")).toBe("/publications/voyage");
    expect(chapterLink.querySelector("svg.lucide-book-open")).toBeTruthy();
    expect(ui.getByText("· Mars")).toBeTruthy();
    expect(ui.getByTitle(/1\s234 vues/)).toBeTruthy();
    expect(ui.getByTitle("2 mentions J’aime")).toBeTruthy();
    expect(ui.getByTitle("0 commentaire")).toBeTruthy();
    expect(ui.queryByTitle(/chapitre/)).toBeNull();
  });
});

test("les cartes présentent les compteurs sans genre en grille et en liste", () => {
  withDom(() => {
    const router = catalogRouter();
    const details = { ...series, creator, description: "Mission sur Mars", lastPublishedAt: publishedAt };
    const card = (layout) => createElement(RouterContextProvider, { router }, createElement(DiscoverSeriesCard, { layout, series: details }));
    const { container, rerender } = render(card("grid"));
    const ui = within(container);
    for (const layout of ["grid", "list"]) {
      rerender(card(layout));
      expect(ui.getByRole("link", { name: /Mars.*0 vue, 1 mention J’aime, 2 chapitres/ }).getAttribute("href")).toBe("/series/mars");
      expect(ui.queryByText(series.genre)).toBeNull();
      expect(Boolean(ui.queryByText(details.description))).toBe(layout === "list");
    }
    expect(ui.getByText("2 chapitres")).toBeTruthy();
    expect(ui.getByTitle("0 vue")).toBeTruthy();
    expect(ui.getByTitle("1 mention J’aime")).toBeTruthy();
    expect(ui.queryByText("J’aime")).toBeNull();
    expect(ui.queryByTitle(/commentaire/)).toBeNull();
    expect(ui.getByRole("link", { name: creator.name }).getAttribute("href")).toBe("/createurs/alice");
    expect(ui.getByRole("time").dateTime).toBe(new Date(publishedAt).toISOString());
  });
});

test("la grille et la liste abrègent les mêmes totaux sans arrondir le nom accessible du lien", () => {
  withDom(() => {
    const router = catalogRouter();
    const details = { ...series, viewCount: 1_234_567, likeCount: 950_000, chapterCount: 1_298 };
    const card = (layout) => createElement(RouterContextProvider, { router }, createElement(DiscoverSeriesCard, { layout, series: details }));
    const { container, rerender } = render(card("grid"));
    const ui = within(container);
    for (const layout of ["grid", "list"]) {
      rerender(card(layout));
      expect(ui.getByText("1,2 M")).toBeTruthy();
      expect(ui.getByText("950 k")).toBeTruthy();
      expect(ui.getByText("1,3 k chapitres")).toBeTruthy();
      expect(ui.getByRole("link", { name: /1\s234\s567 vues, 950\s000 mentions J’aime, 1\s298 chapitres/ })).toBeTruthy();
    }
  });
});

test("le profil affiche le genre et les vues de la série sans répéter le lien du créateur", () => {
  withDom(() => {
    const router = catalogRouter();
    const details = { ...series, creator, viewCount: 19, lastPublishedAt: publishedAt, description: "Mission sur Mars" };
    const card = (layout) => createElement(RouterContextProvider, { router }, createElement(SeriesCard, {
      layout, series: details, variant: "creator",
    }));
    const { container, rerender } = render(card("grid"));
    const ui = within(container);
    for (const layout of ["grid", "list"]) {
      rerender(card(layout));
      expect(ui.getByRole("link").getAttribute("href")).toBe("/series/mars");
      expect(ui.getByText(series.genre)).toBeTruthy();
      expect(ui.getByTitle("19 vues")).toBeTruthy();
      expect(ui.queryByText(creator.name)).toBeNull();
    }
    expect(ui.getByRole("link", { name: /Voir la série Mars · 19 vues, 1 mention J’aime, 2 chapitres/ })).toBeTruthy();
    expect(ui.getByTitle("1 mention J’aime")).toBeTruthy();
    expect(ui.queryByText("vues")).toBeNull();
    expect(ui.queryByText("J’aime")).toBeNull();
    expect(ui.getByText(details.description)).toBeTruthy();
    expect(ui.getByRole("time").dateTime).toBe(new Date(publishedAt).toISOString());
  });
});

test("la liste distingue les liens du chapitre, de sa série et de son créateur", () => {
  withDom(() => {
    const router = catalogRouter();
    const chapter = {
      _id: "voyage", title: "Le voyage", description: "Départ imminent", creator, publishedAt,
      cover: null, pageCount: 4, viewCount: 7, likeCount: 2, commentCount: 1,
    };
    const card = (parent, layout = "list") => createElement(RouterContextProvider, { router }, createElement(RecentChapterCard, {
      layout, variant: "discover", chapter: { ...chapter, series: parent },
    }));
    const { container, rerender } = render(card({ _id: series._id, title: series.title, chapter: 2 }));
    const ui = within(container);
    const href = (name) => ui.getByRole("link", { name }).getAttribute("href");
    expect(href("Voir la série Mars")).toBe("/series/mars");
    expect(href("Chapitre 2 · Mars")).toBe("/publications/voyage");
    expect(href("Lire le chapitre 2 · Mars")).toBe("/publications/voyage");
    expect(href(creator.name)).toBe("/createurs/alice");
    expect(ui.getByRole("time").dateTime).toBe(new Date(publishedAt).toISOString());
    expect(ui.getByText("4 pages")).toBeTruthy();
    expect(ui.getByTitle("7 vues")).toBeTruthy();
    expect(ui.getByTitle("1 commentaire")).toBeTruthy();
    expect(ui.getByText(chapter.title)).toBeTruthy();
    expect(ui.getByText(chapter.description)).toBeTruthy();

    rerender(card(null));
    expect(href("Lire Le voyage")).toBe("/publications/voyage");
    expect(ui.queryByRole("link", { name: /Voir la série/ })).toBeNull();
    rerender(card(null, "grid"));
    expect(ui.getByTitle("7 vues")).toBeTruthy();
  });
});

test("les onglets et le menu de format restent accessibles même sans résultat", () => {
  withDom(() => {
    const router = catalogRouter("?vue=series&format=webtoon");
    const empty = { page: [], continueCursor: "", isDone: true };
    const client = {
      watchQuery: () => ({ localQueryResult: () => empty, onUpdate: () => () => {} }),
    };
    const catalog = (series) => createElement(RouterContextProvider, { router },
      createElement(ConvexProvider, { client }, createElement(DiscoverCatalog, {
        series, format: "webtoon", tags: [], layout: "grid", onLayoutChange: () => {},
      })));
    const { container, rerender } = render(catalog(true));
    for (const series of [true, false]) {
      rerender(catalog(series));
      const region = within(container).getByRole("region", { name: series ? "Séries à suivre" : "Derniers chapitres" });
      const ui = within(region);
      const tabs = within(ui.getByRole("navigation", { name: "Explorer le catalogue" }));
      expect(tabs.getByRole("link", { name: /Derniers chapitres/ }).getAttribute("href")).toBe("/decouvrir?format=webtoon");
      expect(tabs.getByRole("link", { name: "Créateurs" }).getAttribute("href")).toBe("/decouvrir?vue=createurs");
      expect(ui.getByRole("button", { name: "Format de lecture, Webtoons" })).toBeTruthy();
      expect(ui.getByRole("button", { name: "Afficher en liste" })).toBeTruthy();
      expect(Boolean(ui.queryByRole("button", { name: /Trier les séries/ }))).toBe(series);
      expect(ui.getByRole("status").textContent).toContain("pas encore publié de webtoon");
    }
  });
});

test("changer de format retire les séries à la une du format précédent pendant le chargement", () => {
  withDom(() => {
    const first = { page: [series], continueCursor: "", isDone: true };
    const client = {
      watchQuery: (_, args) => ({ localQueryResult: () => args.webtoon ? undefined : first, onUpdate: () => () => {} }),
    };
    const { result, rerender } = renderHook((format) => useSeriesCatalog(true, "recentes", [], format), {
      initialProps: "planches",
      wrapper: ({ children }) => createElement(ConvexProvider, { client }, children),
    });
    expect(result.current.featured).toEqual([series]);
    rerender("webtoon");
    expect(result.current.featured).toEqual([]);
    expect(result.current.loadingFeatured).toBe(true);
  });
});

test("un changement de tri ne charge que la première page et conserve les nouveautés à la une", () => {
  withDom(() => {
    const page = Array.from({ length: 12 }, (_, i) => ({ ...series, _id: String(i) }));
    const first = { page, continueCursor: "suite", isDone: false };
    const featured = page.slice(0, 3);
    let latest;
    let onLatest;
    const top = { ...series, _id: "top", viewCount: 23 };
    const ranked = { ...first, page: [top, ...page.slice(0, 11)], continueCursor: "après-top" };
    const second = { page: [page[11]], continueCursor: "", isDone: true };
    const requests = new Set();
    const active = new Set();
    const client = {
      watchQuery(query, args) {
        expect(getFunctionName(query)).toBe("comicSeries:list");
        const { cursor, numItems } = args.paginationOpts;
        const key = [args.sort ?? "recentes", numItems, cursor ?? "début"].join("/");
        requests.add(key);
        const data = cursor ? second : args.sort ? ranked : first;
        return {
          localQueryResult: () => numItems === 3 ? latest : data,
          onUpdate: (callback) => {
            if (numItems === 3) onLatest = callback;
            active.add(key);
            return () => active.delete(key);
          },
        };
      },
    };
    const { result, rerender } = renderHook((sort) => useSeriesCatalog(true, sort), {
      initialProps: "recentes",
      wrapper: ({ children }) => createElement(ConvexProvider, { client }, children),
    });
    expect(result.current.results).toEqual(page);
    expect([...requests]).toEqual(["recentes/12/début"]);
    requests.clear();
    rerender("vues");
    expect(result.current.results).toEqual(ranked.page);
    expect(result.current.loadingFeatured).toBe(false);
    expect(result.current.featured).toEqual(featured);
    latest = { ...first, page: featured };
    act(() => onLatest());
    expect(result.current.status).toBe("CanLoadMore");
    expect(requests).toEqual(new Set(["vues/12/début", "recentes/3/début"]));
    act(() => result.current.loadMore());
    expect(requests.has("vues/12/après-top")).toBe(true);
    expect(result.current.results).toEqual([top, ...page]);
    expect(result.current.status).toBe("Exhausted");
    for (const sort of ["suivies", "chapitres", "anciennes", "titre"]) {
      rerender(sort);
      expect(active).toEqual(new Set([`${sort}/12/début`, "recentes/3/début"]));
      expect(result.current.results).toHaveLength(12);
      expect(result.current.featured).toEqual(featured);
      expect(result.current.status).toBe("CanLoadMore");
    }
    rerender("recentes");
    expect([...active]).toEqual(["recentes/12/début"]);
    expect(result.current.results).toEqual(page);
  });
});

test("les tags de l’URL filtrent les pages du catalogue en conservant le tri et les séries à la une", () => {
  withDom(() => {
    const tags = parseSeriesTags("Humour,Inconnu,Humour,Enquête,Action,Romance");
    expect(tags).toEqual(["Humour", "Enquête", "Action"]);
    expect(parseSeriesTags({ tag: "Action" })).toEqual([]);
    const requests = [];
    const client = {
      watchQuery(query, args) {
        requests.push(args);
        const page = args.tags ? [] : [series];
        const data = { page, continueCursor: "suite", isDone: !!args.paginationOpts.cursor };
        return { localQueryResult: () => data, onUpdate: () => () => {} };
      },
    };
    const { result, rerender } = renderHook((filters) => useSeriesCatalog(true, "vues", filters), {
      initialProps: [],
      wrapper: ({ children }) => createElement(ConvexProvider, { client }, children),
    });
    act(() => result.current.loadMore());
    rerender(tags);
    expect(requests.at(-1)).toEqual({ sort: "vues", tags, paginationOpts: { cursor: null, numItems: 12 } });
    expect(result.current.featured).toEqual([series]);
    act(() => result.current.loadMore());
    expect(requests.at(-1)).toEqual({ sort: "vues", tags, paginationOpts: { cursor: "suite", numItems: 12 } });
    expect(result.current.results).toEqual([]);
    rerender([]);
    expect(result.current.results).toEqual([series]);
  });
});
