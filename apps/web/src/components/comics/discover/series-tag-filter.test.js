import { expect, test } from "bun:test";
import { seriesTagGroups, seriesTags } from "@my-better-t-app/backend/series-tags";
import { act, fireEvent, render, within } from "@testing-library/react/pure";
import { createElement, useState } from "react";
import { cycleTag, parseSeriesTags, seriesCatalogArgs } from "@/lib/comic/series-sort";
import { searchSeriesTags } from "@/lib/comic/series-tag-search";
import { setupReaderTests } from "../reader/reader-test-utils";
import { SeriesTagSourceContext } from "../series/use-series-tag-counts";
import { watchTagPage, withTagCombinations } from "./discover-test-utils";
import { ActiveSeriesTags, SeriesTagPanel } from "./series-tag-filter";

setupReaderTests();

test("le panneau se limite au bas de la colonne à l’approche du pied de page", () => {
  const ui = render(withTagCombinations(createElement(SeriesTagPanel, { tags: [], onChange: () => {} }), () => watchTagPage()));
  const column = ui.getByRole("complementary").parentElement;
  const bottom = () => column.style.getPropertyValue("--column-bottom");
  column.getBoundingClientRect = () => ({ bottom: window.innerHeight + 200 });
  fireEvent.scroll(window);
  expect(bottom()).toBe(`${window.innerHeight}px`);
  column.getBoundingClientRect = () => ({ bottom: 452 });
  fireEvent.scroll(window);
  expect(bottom()).toBe("452px");
  column.getBoundingClientRect = () => ({ bottom: 600 });
  fireEvent.resize(window);
  expect(bottom()).toBe("600px");
});

test("les liens gardent tous les tags et la recherche accepte les accents et les variantes manga", () => {
  expect(parseSeriesTags(seriesTags.join(","))).toEqual(seriesTags);
  const matches = text => searchSeriesTags(text).flatMap(group => group.tags);
  expect(matches("yokai")).toContain("Yōkai");
  expect(matches("SHOUNEN")).toContain("Shōnen");
  expect(matches("slice of life")).toEqual(["Tranche de vie"]);
  expect(matches("heroS surpuissant")).toEqual(["Héros surpuissant"]);
  expect(matches("magie")).toContain("École de magie");
  expect(matches("zzzzz")).toEqual([]);
});

test("les liens conservent les exclusions, le dernier choix prévaut et les nouveautés respectent les exclusions", () => {
  const filters = parseSeriesTags("Action,Inconnu,-Horreur,-Action,-Inconnu,Science-fiction,-Horreur");
  expect(filters).toEqual(["-Action", "-Horreur", "Science-fiction"]);
  const common = { webtoon: false, excludedTags: ["Action", "Horreur"] };
  expect(seriesCatalogArgs("titre", filters, "planches")).toEqual({
    catalog: { ...common, sort: "titre", tags: ["Science-fiction"] }, featured: common,
  });
  expect(seriesCatalogArgs("recentes", ["-Action"])).toEqual({ catalog: { excludedTags: ["Action"] }, featured: undefined });
  expect(cycleTag(["Action", "Enquête"], "Action")).toEqual(["-Action", "Enquête"]);
  expect(cycleTag(["-Action", "Enquête"], "Action")).toEqual(["Enquête"]);
});

test("tous les tags sont accessibles en un clic et la sélection précède la recherche", () => {
  function Filters() {
    const [tags, onChange] = useState(["Enquête"]);
    return createElement("div", null,
      createElement(SeriesTagPanel, { tags, onChange }),
      tags.length > 0 && createElement("section", { "aria-label": "Mobile" }, createElement(ActiveSeriesTags, { tags, onChange })));
  }

  const ui = render(withTagCombinations(createElement(Filters), () => watchTagPage([{ tags: seriesTags, count: 1 }])));
  const panel = within(ui.getByRole("complementary", { name: "Filtrer les séries par tags" }));
  const collections = panel.getByRole("link", { name: "Collections" });
  expect(collections.getAttribute("href")).toBe("/tags");
  const button = name => panel.getByRole("button", { name });
  const selection = panel.getByRole("group", { name: "Tags sélectionnés" });
  const search = panel.getByRole("textbox", { name: "Rechercher un tag" });
  expect(selection.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  for (const { label, tags } of seriesTagGroups) {
    const category = panel.getByRole("group", { name: label });
    expect(within(category).getAllByRole("button").map(button => button.firstChild.textContent)).toEqual([...tags]);
  }
  expect(button("Enquête").getAttribute("aria-pressed")).toBe("true");
  for (const tag of ["Action", "Science-fiction", "Aventure", "Isekai"]) fireEvent.click(button(tag));
  expect(within(selection).getAllByRole("button", { name: /^Retirer/ })).toHaveLength(5);
  expect(button("Isekai").getAttribute("aria-pressed")).toBe("true");
  const mobile = within(ui.getByRole("region", { name: "Mobile" }));
  fireEvent.click(mobile.getByRole("button", { name: "Retirer le tag Action" }));
  expect(button("Action").getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(button("Enquête"));
  expect(button("Enquête").getAttribute("aria-description")).toContain("Exclu");
  expect(mobile.getByRole("button", { name: "Retirer l’exclusion du tag Enquête" })).toBeTruthy();
  fireEvent.click(button("Enquête"));
  expect(button("Enquête").getAttribute("aria-pressed")).toBe("false");
  expect(mobile.queryByRole("button", { name: "Retirer l’exclusion du tag Enquête" })).toBeNull();
  fireEvent.click(button("Exclure le tag Aventure"));
  expect(button("Aventure").getAttribute("aria-description")).toContain("Exclu");
  fireEvent.click(button("Retirer l’exclusion du tag Aventure"));
  expect(button("Aventure").getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(button("Isekai"));
  fireEvent.click(button("Tout effacer"));
  expect(ui.queryByRole("group", { name: "Tags sélectionnés" })).toBeNull();
  expect(panel.getByRole("link", { name: "Collections" })).toBe(collections);
});

test("les compteurs cumulent les pages, conservent les tags actifs et suivent les inclusions, exclusions et formats", () => {
  function Filters() {
    const [tags, onChange] = useState([]);
    return createElement(SeriesTagPanel, { tags, onChange, format: "webtoon" });
  }
  const queries = new Set();
  const ui = render(withTagCombinations(createElement(Filters), args => {
    queries.add(JSON.stringify(args));
    return args.paginationOpts.cursor ? watchTagPage([
      { tags: ["Humour"], webtoon: true, count: 1 }, { tags: ["Action"], webtoon: true, count: 2 },
      { tags: ["Humour"], count: 5 }, { tags: ["Action"], count: 2 },
    ]) : watchTagPage([
      { tags: ["Action", "Humour"], webtoon: true, count: 1 },
      { tags: ["Humour", "Aventure"], webtoon: true, count: 1 },
      { tags: ["Aventure"], count: 1 },
    ], "suite");
  }));
  const genres = within(ui.getByRole("group", { name: "Genres" }));
  const button = name => genres.getByRole("button", { name });
  expect(genres.getAllByRole("button").map(b => b.textContent)).toEqual(["Humour3", "Action3", "Aventure1"]);
  expect(ui.queryByRole("button", { name: "Shōnen" })).toBeNull();
  fireEvent.click(button("Action"));
  expect(button("Humour").title).toBe("1 série");
  expect(button("Aventure").disabled).toBe(true);
  fireEvent.click(button("Action"));
  expect(button("Action").title).toBe("0 série");
  expect(button("Action").disabled).toBe(false);
  expect(button("Humour").title).toBe("2 séries");
  fireEvent.click(button("Action"));
  expect(button("Humour").title).toBe("3 séries");
  expect(queries.size).toBe(2);
});

test("un lien vers un tag qui n’est plus utilisé permet toujours de retirer le filtre", () => {
  const changes = [];
  const ui = render(withTagCombinations(createElement(SeriesTagPanel, {
    tags: ["-Sport"], onChange: next => changes.push(next),
  }), () => watchTagPage([{ tags: ["Action"], count: 2 }])));
  const button = ui.getByRole("button", { name: "Sport" });
  expect(button.title).toBe("0 série");
  fireEvent.click(button);
  expect(changes).toEqual([[]]);
});

test("1 000 combinaisons distinctes gardent quatre abonnements même en changeant les filtres", () => {
  const rows = Array.from({ length: 1000 }, (_, i) => ({
    tags: ["Sport", ...seriesTags.slice(0, 10).filter((_, bit) => (i & (1 << bit)) !== 0)],
    chapterCount: i + 1, releaseStatus: i >= 750 ? "Terminée" : "En cours",
    webtoon: i >= 500 || undefined, count: 1,
  }));
  const pages = Array.from({ length: 4 }, (_, i) => ({
    page: rows.slice(256 * i, 256 * (i + 1)), isDone: i === 3, continueCursor: String(i + 1),
  }));
  let ready = false;
  const listeners = new Set();
  const subscriptions = [];
  function read({ paginationOpts, ...filters }) {
    expect(filters).toEqual({});
    expect(paginationOpts.numItems).toBe(256);
    const index = Number(paginationOpts.cursor);
    return {
      localQueryResult: () => (index === 3 && !ready ? undefined : pages[index]),
      onUpdate(update) {
        subscriptions.push(index);
        listeners.add(update);
        return () => listeners.delete(update);
      },
    };
  }
  function Filters() {
    const [tags, onChange] = useState([]);
    const [format, setFormat] = useState();
    const [criteria, setCriteria] = useState({});
    const value = { filters: {}, status: "CanLoadMore", results: [], criteria };
    return createElement(SeriesTagSourceContext.Provider, { value },
      createElement("button", { onClick: () => setFormat("webtoon") }, "Webtoons"),
      createElement("button", { onClick: () => setCriteria({ releaseStatus: "Terminée" }) }, "Terminées"),
      createElement("button", { onClick: () => setCriteria({ ...criteria, minChapters: 751, maxChapters: 800 }) }, "751 à 800"),
      createElement(SeriesTagPanel, { tags, onChange, format }));
  }
  const ui = render(withTagCombinations(createElement(Filters), read));
  const refresh = () => act(() => listeners.forEach(update => update()));
  const button = name => ui.getByRole("button", { name });
  expect(ui.getByText("Chargement des tags…")).toBeTruthy();
  expect(ui.queryByRole("button", { name: "Action" })).toBeNull();
  ready = true;
  refresh();
  expect(button("Action").title).toBe("500 séries");
  fireEvent.click(button("Action"));
  expect(button("Sport").title).toBe("500 séries");
  fireEvent.click(button("Aventure"));
  expect(button("Sport").title).toBe("250 séries");
  fireEvent.click(button("Aventure"));
  expect(button("Sport").title).toBe("250 séries");
  expect(button("Aventure").title).toBe("0 série");
  fireEvent.click(button("Webtoons"));
  expect(button("Sport").title).toBe("125 séries");
  // Une publication dans un groupe déjà affiché met à jour le total sans réabonnement.
  const last = pages[3];
  pages[3] = { ...last, page: last.page.map((row, i) => i === 1 ? { ...row, count: 2 } : row) };
  refresh();
  expect(button("Sport").title).toBe("126 séries");
  fireEvent.click(button("Terminées"));
  expect(button("Sport").title).toBe("63 séries");
  fireEvent.click(button("751 à 800"));
  expect(button("Sport").title).toBe("13 séries");
  expect(subscriptions).toEqual([0, 1, 2, 3]);
});
