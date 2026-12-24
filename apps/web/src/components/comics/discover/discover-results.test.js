import { expect, test } from "bun:test";
import { RouterContextProvider } from "@tanstack/react-router";
import { act, fireEvent, render, within } from "@testing-library/react/pure";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { createElement } from "react";
import { RouteListCacheContext } from "@/hooks/use-route-list";
import { DiscoverCatalog } from "./discover-catalog";
import { catalogRouter, watchTagPage, withDom } from "./discover-test-utils";
import { DiscoverVisitContext } from "./use-discover-visit";

function renderCatalog(columns, counts, series = false, visit = null, { cards = [], tags = [] } = {}) {
  const router = catalogRouter(series ? "?vue=series" : "");
  const motion = Object.assign(new window.EventTarget(), { matches: true });
  window.matchMedia = () => motion;
  let resize;
  globalThis.ResizeObserver = class {
    constructor(update) { this.update = update; }
    observe(grid) {
      resize = (count) => {
        columns = count;
        grid.style.gridTemplateColumns = Array(count).fill("150px").join(" ");
        this.update();
      };
      resize(columns);
    }
    disconnect() {}
  };

  let index = 0;
  const pages = counts.map((count, i) => count === null ? undefined : ({
    page: Array.from({ length: count }, () => ({
      _id: String(++index), title: `Titre ${index}`, cover: null, viewCount: 0, likeCount: 0,
      ...(series ? { chapterCount: 1, tags: [], ...cards[index - 1] } : { pageCount: 2, commentCount: 0 }),
    })),
    isDone: i === counts.length - 1, continueCursor: String(i + 1),
  }));
  const requests = new Set();
  const queries = new Set();
  const filters = new Map();
  const listeners = new Set();
  const client = {
    watchQuery(query, args) {
      queries.add(JSON.stringify([getFunctionName(query), args]));
      const { tags, excludedTags, sort, webtoon, paginationOpts: { cursor, numItems } } = args;
      if (getFunctionName(query) === "comicSeries:tagCombinations") return watchTagPage([
        { tags: ["Action"], count: 11 }, { tags: ["Action", "Sport"], count: 2 },
      ]);
      if (numItems !== 3) {
        expect(numItems).toBe(12);
        requests.add(cursor);
      }
      const filtered = tags || excludedTags || sort || webtoon !== undefined;
      const key = JSON.stringify([tags, excludedTags, sort, webtoon]);
      return {
        localQueryResult: () => (filtered ? filters.get(key) : pages)?.[Number(cursor)],
        onUpdate(update) {
          listeners.add(update);
          return () => listeners.delete(update);
        },
      };
    },
  };
  const catalog = (props) => {
    const listing = createElement(DiscoverCatalog, {
      series, tags: [], layout: "grid", onLayoutChange: () => {}, ...props,
    });
    return createElement(RouterContextProvider, { router },
      createElement(ConvexProvider, { client },
        createElement(DiscoverVisitContext, { value: visit },
          createElement(RouteListCacheContext, { value: visit?.lists }, listing))));
  };
  const { container, rerender, unmount } = render(catalog({ tags }));
  const region = within(container).getByRole("region", { name: series ? "Séries à suivre" : "Derniers chapitres" });
  return {
    region, container, requests, queries, unmount,
    titles: () => Array.from(region.querySelectorAll("[data-discover-results] h3"), (title) => title.textContent),
    more: () => within(region).queryByRole("button", { name: "Afficher la suite" }),
    resize: (count) => act(() => resize(count)),
    change: (props) => rerender(catalog(props)),
    updateFirstPage(changes) {
      pages[0] = { ...pages[0], ...changes };
      act(() => listeners.forEach(update => update()));
    },
    filteredPages({ tags, excludedTags, sort, webtoon }, ...counts) {
      filters.set(JSON.stringify([tags, excludedTags, sort, webtoon]), counts.map((count, i) => ({
        page: pages[0].page.slice(0, count), continueCursor: String(i + 1), isDone: i === counts.length - 1,
      })));
      act(() => listeners.forEach(update => update()));
    },
  };
}

test("un catalogue complet filtre les séries, la une et les compteurs avec un seul abonnement", () => {
  withDom(() => {
    const ui = renderCatalog(4, [3], true, null, { cards: [
      { tags: ["Action", "Sport"], webtoon: true }, { tags: ["Action"] }, { tags: ["Humour"] },
    ] });
    const counts = name => within(ui.region).getByRole("button", { name }).title;
    expect(counts("Action")).toBe("2 séries");
    ui.change({ tags: ["Action"] });
    expect(ui.titles()).toEqual(["Titre 1", "Titre 2"]);
    expect(counts("Humour")).toBe("0 série");
    ui.change({ tags: ["Action", "-Sport"] });
    expect(ui.titles()).toEqual(["Titre 2"]);
    expect(counts("Action")).toBe("1 série");
    const featured = within(ui.container).getByRole("region", { name: "Séries récentes à la une" });
    expect(within(featured).queryByRole("button", { name: /Afficher Titre 1/ })).toBeNull();
    expect(within(featured).getByRole("button", { name: "Afficher Titre 3 (2 sur 2)" })).toBeTruthy();
    ui.change({ tags: ["-Action"], format: "planches" });
    expect(ui.titles()).toEqual(["Titre 3"]);
    ui.change({ tags: ["Sport", "Action"], format: "webtoon" });
    expect(ui.titles()).toEqual(["Titre 1"]);
    expect(ui.queries.size).toBe(1);
    ui.updateFirstPage({ page: [] });
    expect(ui.titles()).toEqual([]);
    expect(counts("Sport")).toBe("0 série");
    expect(ui.queries.size).toBe(1);
  });
});

test("les critères filtrent localement les cartes, la une et les compteurs d’un catalogue complet", () => {
  withDom(() => {
    const ui = renderCatalog(4, [4], true, null, { cards: [
      { tags: ["Action"], chapterCount: 50, releaseInfo: { status: "Terminée" } },
      { tags: ["Action", "Sport"], chapterCount: 49, releaseInfo: { status: "Terminée" } },
      { tags: ["Sport"], chapterCount: 50, releaseInfo: { status: "En pause" } },
      { tags: [], chapterCount: 51 },
    ] });
    const criteria = { releaseStatus: "Terminée", minChapters: 50, maxChapters: 50 };
    ui.change({ criteria });
    expect(ui.titles()).toEqual(["Titre 1"]);
    expect(within(ui.region).getByRole("button", { name: "Action" }).title).toBe("1 série");
    expect(within(ui.region).getByRole("button", { name: "Sport" }).title).toBe("0 série");
    const featured = within(ui.container).getByRole("region", { name: "Séries récentes à la une" });
    expect(within(featured).queryByRole("group", { name: "Navigation de la mise en avant" })).toBeNull();
    ui.change({ criteria: { releaseStatus: "En cours" } });
    expect(ui.titles()).toEqual(["Titre 4"]);
    ui.change({ criteria: { minChapters: 50 }, tags: ["-Sport"] });
    expect(ui.titles()).toEqual(["Titre 1", "Titre 4"]);
    ui.change({ criteria: { minChapters: 60 } });
    expect(within(ui.region).getByRole("status").textContent).toContain("nombre de chapitres");
    expect(ui.queries.size).toBe(1);
  });
});

test("le catalogue paginé garde ses groupes en changeant les critères et n’envoie que les filtres validés", () => {
  withDom(() => {
    const ui = renderCatalog(4, [12, 12], true);
    ui.change({ criteria: { minChapters: 50 } });
    ui.change({ criteria: { releaseStatus: "En pause", maxChapters: 10 } });
    const queries = [...ui.queries].map(key => JSON.parse(key));
    expect(queries.filter(([name]) => name === "comicSeries:tagCombinations")).toHaveLength(1);
    expect(queries.filter(([name]) => name === "comicSeries:list").map(([, { paginationOpts, ...rest }]) => rest))
      .toEqual([{}, { minChapters: 50 }, { releaseStatus: "En pause", maxChapters: 10 }]);
  });
});

test("la reprise de la pagination réactive les requêtes ciblées et ne montre aucun total partiel", () => {
  withDom(() => {
    const ui = renderCatalog(4, [2], true, null, { cards: [{ tags: ["Action"] }, { tags: ["Sport"] }] });
    const count = () => within(ui.region).getByRole("button", { name: "Sport" }).title;
    ui.change({ tags: ["Action"], layout: "list" });
    expect(count()).toBe("0 série");
    ui.updateFirstPage({ isDone: false });
    expect(count()).toBe("2 séries");
    ui.filteredPages({ tags: ["Action"] }, 1, 12);
    expect(count()).toBe("2 séries");
    expect([...ui.queries].filter(key => key.includes("tagCombinations"))).toHaveLength(1);
  });
});

test("un résultat filtré complet évite le recomptage même si le catalogue est paginé", () => {
  withDom(() => {
    const ui = renderCatalog(4, [12, 1], true, null, { cards: [{ tags: ["Action", "Sport"] }] });
    expect(within(ui.region).getByRole("button", { name: "Action" }).title).toBe("13 séries");
    ui.change({ tags: ["Action"] });
    ui.filteredPages({ tags: ["Action"] }, 1);
    expect(within(ui.region).getByRole("button", { name: "Sport" }).title).toBe("1 série");
    expect([...ui.queries].filter(key => key.includes("tagCombinations"))).toHaveLength(1);
  });
});

test("le tri d’un catalogue paginé conserve le champ et les compteurs globaux déjà actifs", () => {
  withDom(() => {
    const ui = renderCatalog(4, [12, 1], true);
    const panel = within(ui.region);
    const input = panel.getByRole("textbox", { name: "Rechercher un tag" });
    ui.change({ sort: "titre" });
    expect(input.isConnected).toBe(true);
    expect(panel.getByRole("button", { name: "Action" }).title).toBe("13 séries");
    ui.filteredPages({ sort: "titre" }, 12, 1);
    expect([...ui.queries].filter(key => key.includes("tagCombinations"))).toHaveLength(1);
  });
});

test("le retour du lecteur réutilise la liste complète alors qu’un lien filtré direct reste ciblé", () => {
  withDom(() => {
    const visit = { lists: new Map() };
    const tags = ["Action"];
    const first = renderCatalog(4, [2], true, visit, { cards: [{ tags }, { tags: ["Sport"] }] });
    first.change({ tags });
    first.unmount();
    const back = renderCatalog(4, [null], true, visit, { tags });
    expect(back.titles()).toEqual(["Titre 1"]);
    expect(back.queries.size).toBe(1);
    back.unmount();
    const direct = renderCatalog(4, [2], true, null, { tags });
    const lists = [...direct.queries].map(key => JSON.parse(key))
      .filter(([name, args]) => name === "comicSeries:list" && args.paginationOpts.numItems === 12);
    expect(lists.map(([, args]) => args.tags)).toEqual([tags]);
  });
});

test("les séries réservent les emplacements au premier chargement et quand on demande la suite", () => {
  withDom(() => {
    const first = renderCatalog(4, [null], true);
    expect(first.region.querySelector("[data-discover-results]").children).toHaveLength(8);
    first.unmount();
    const ui = renderCatalog(4, [12, null], true);
    fireEvent.click(ui.more());
    const grid = ui.region.querySelector("[data-discover-results]");
    expect(ui.titles()).toHaveLength(12);
    expect(grid.children).toHaveLength(16);
    expect(grid.hasAttribute("inert")).toBe(false);
    expect(grid.querySelector('[data-slot="skeleton"]')).toBeTruthy();
  });
});

test("les changements rapides de tags gardent les cartes en place et réinitialisent les rangées à la réponse", () => {
  withDom(() => {
    const ui = renderCatalog(4, [12, 12], true);
    fireEvent.click(ui.more());
    const grid = ui.region.querySelector("[data-discover-results]");
    const first = grid.firstElementChild;
    const original = ui.titles();
    expect(original).toHaveLength(16);
    ui.change({ tags: ["Action"] });
    expect(ui.titles()).toEqual(original);
    expect(grid.getAttribute("aria-busy")).toBe("true");
    expect(grid.hasAttribute("inert")).toBe(true);
    expect(grid.querySelector('[data-slot="skeleton"]')).toBeNull();
    expect(ui.more()).toBeNull();

    const tags = ["Action", "Sport"];
    ui.change({ tags });
    ui.filteredPages({ tags: ["Action"] }, 1);
    expect(ui.titles()).toEqual(original);
    ui.filteredPages({ tags }, 0, 12);
    expect(ui.titles()).toEqual(original.slice(0, 8));
    expect(grid.firstElementChild).toBe(first);
    expect(grid.getAttribute("aria-busy")).toBe("false");
    expect(grid.hasAttribute("inert")).toBe(false);
    fireEvent.click(ui.more());
    expect(ui.titles()).toHaveLength(12);
  });
});

test("les exclusions seules et combinées filtrent aussi la une et permettent un catalogue vide", () => {
  withDom(() => {
    const ui = renderCatalog(4, [12, 1], true);
    const featured = () => within(ui.container).queryByRole("region", { name: "Séries récentes à la une" });
    expect(featured()).toBeTruthy();
    ui.change({ tags: ["-Action"] });
    ui.filteredPages({ excludedTags: ["Action"] }, 0);
    expect(ui.titles()).toEqual([]);
    expect(featured()).toBeNull();
    expect(within(ui.region).getByRole("status").textContent).toContain("retirer un tag");
    ui.change({ tags: ["Humour", "-Sport"] });
    ui.filteredPages({ excludedTags: ["Sport"] }, 0, 3);
    ui.filteredPages({ tags: ["Humour"], excludedTags: ["Sport"] }, 2);
    expect(ui.titles()).toEqual(["Titre 1", "Titre 2"]);
    expect(featured()).toBeTruthy();
  });
});

test("en liste, une sélection vide reste affichée jusqu’à la réponse du filtre suivant", () => {
  withDom(() => {
    const ui = renderCatalog(4, [12, 1], true);
    ui.change({ layout: "list" });
    ui.change({ layout: "list", tags: ["Sport"] });
    expect(ui.region.querySelector('[data-slot="skeleton"]')).toBeNull();
    expect(ui.titles()).toHaveLength(12);
    ui.filteredPages({ tags: ["Sport"] }, 0);
    expect(ui.titles()).toEqual([]);
    ui.change({ layout: "list", tags: ["Action"] });
    expect(ui.region.querySelector('[data-slot="skeleton"]')).toBeNull();
    expect(within(ui.region).getByRole("status").textContent).toContain("Aucune série");
    ui.filteredPages({ tags: ["Action"] }, 2);
    expect(ui.titles()).toHaveLength(2);
    expect(within(ui.region).queryByRole("status")).toBeNull();
    ui.change({ layout: "list", tags: [] });
    expect(ui.titles()).toHaveLength(12);
  });
});

test("le tri conserve la grille des séries jusqu’à la réponse du dernier tri demandé", () => {
  withDom(() => {
    const ui = renderCatalog(4, [12, 12], true);
    fireEvent.click(ui.more());
    const grid = ui.region.querySelector("[data-discover-results]");
    const first = grid.firstElementChild;
    ui.change({ sort: "vues" });
    ui.change({ sort: "titre" });
    ui.filteredPages({ sort: "vues" }, 1);
    expect(ui.titles()).toHaveLength(16);
    expect(grid.hasAttribute("inert")).toBe(true);
    expect(ui.container.querySelector('[data-slot="skeleton"]')).toBeNull();
    ui.filteredPages({ sort: "titre" }, 12);
    expect(ui.titles()).toHaveLength(8);
    expect(grid.firstElementChild).toBe(first);
    expect(grid.hasAttribute("inert")).toBe(false);
    expect(ui.more()).toBeTruthy();
  });
});

for (const series of [true, false]) {
  test(`le format des ${series ? "séries" : "chapitres"} conserve la liste, le carrousel et les états vides`, () => {
    withDom(() => {
      const ui = renderCatalog(4, [12, 1], series);
      ui.change({ layout: "list" });
      const carousel = ui.container.querySelector("section[aria-roledescription]");
      const grid = ui.region.querySelector("[data-discover-results]");
      ui.change({ layout: "list", format: "webtoon" });
      expect(ui.titles()).toHaveLength(12);
      expect(grid.hasAttribute("inert")).toBe(true);
      expect(carousel.isConnected).toBe(true);
      expect(carousel.hasAttribute("inert")).toBe(true);
      expect(ui.container.querySelector('[data-slot="skeleton"]')).toBeNull();
      ui.filteredPages({ webtoon: true }, 0);
      expect(ui.titles()).toEqual([]);
      expect(within(ui.region).getByRole("status").textContent).toContain("pas encore publié de webtoon");
      ui.change({ layout: "list", format: "planches" });
      expect(ui.container.querySelector('[data-slot="skeleton"]')).toBeNull();
      expect(within(ui.region).getByRole("status").textContent).toContain("pas encore publié de webtoon");
      ui.filteredPages({ webtoon: false }, 2);
      expect(ui.titles()).toHaveLength(2);
      expect(grid.hasAttribute("inert")).toBe(false);
      expect(within(ui.region).queryByRole("status")).toBeNull();
    });
  });
}

test("au retour du lecteur, les rangées et la réserve reviennent avant les réponses de Convex", () => {
  withDom(() => {
    const visit = { lists: new Map() };
    const first = renderCatalog(5, [10, 12, 4], false, visit);
    fireEvent.click(first.more());
    const titles = first.titles();
    expect(titles).toHaveLength(20);
    first.unmount();

    const back = renderCatalog(2, [null, null, null], false, visit);
    expect([...back.requests]).toEqual([null, "1"]);
    expect(back.titles()).toEqual(titles);
    fireEvent.click(back.more());
    expect(back.titles().slice(20)).toEqual(["Titre 21", "Titre 22"]);
    expect([...back.requests]).toEqual([null, "1", "2"]);
  });
});

test("pendant le chargement, seules les places manquantes sont réservées et le bouton est désactivé", () => {
  withDom(() => {
    const ui = renderCatalog(6, [10, null]);
    const grid = ui.region.querySelector('[aria-busy="true"]');
    expect(grid.children).toHaveLength(12);
    expect(ui.titles()).toHaveLength(10);
    expect(within(ui.region).getByRole("button", { name: "Chargement…" }).disabled).toBe(true);
    ui.resize(4);
    expect(grid.children).toHaveLength(8);
    expect(grid.getAttribute("aria-busy")).toBe("false");
    expect(ui.more()).toBeTruthy();
  });
});

test("les chapitres complètent les rangées malgré les pages filtrées et conservent le reliquat final", () => {
  withDom(() => {
    const ui = renderCatalog(6, [10, 0, 12, 5]);
    expect([...ui.requests]).toEqual([null, "1", "2"]);
    expect(ui.titles()).toHaveLength(12);
    fireEvent.click(ui.more());
    expect(ui.titles()).toHaveLength(24);
    expect(ui.requests.size).toBe(4);
    fireEvent.click(ui.more());
    expect(ui.titles()).toEqual(Array.from({ length: 27 }, (_, i) => `Titre ${i + 1}`));
    expect(ui.more()).toBeNull();
  });
});

test("la grille se redimensionne et réutilise les cartes en réserve avant la page suivante", () => {
  withDom(() => {
    const ui = renderCatalog(2, [12, 12, 7]);
    expect(ui.titles()).toHaveLength(6);
    for (const columns of [3, 4, 5, 6, 2]) {
      ui.resize(columns);
      expect(ui.titles()).toHaveLength(Math.max(6, columns * 2));
    }
    fireEvent.click(ui.more());
    expect(ui.titles()).toHaveLength(10);
    expect([...ui.requests]).toEqual([null]);
    ui.resize(7);
    expect(ui.titles()).toHaveLength(28);
    ui.resize(5);
    expect(ui.titles()).toHaveLength(20);
    ui.filteredPages({ webtoon: true }, 12);
    ui.change({ format: "webtoon" });
    expect(ui.titles()).toHaveLength(10);
  });
});

test("les séries gardent la pagination classique en liste et les rangées demandées au retour en grille", () => {
  withDom(() => {
    const ui = renderCatalog(4, [12, 12, 3], true);
    expect(ui.titles()).toHaveLength(8);
    fireEvent.click(ui.more());
    expect(ui.titles()).toHaveLength(16);
    ui.change({ layout: "list" });
    expect(ui.titles()).toHaveLength(24);
    fireEvent.click(ui.more());
    expect(ui.titles()).toHaveLength(27);
    expect(ui.more()).toBeNull();
    ui.change({ layout: "grid" });
    expect(ui.titles()).toHaveLength(16);
    expect(ui.more()).toBeTruthy();
  });
});
