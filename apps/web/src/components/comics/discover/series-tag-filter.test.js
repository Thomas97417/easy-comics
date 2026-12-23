import { expect, test } from "bun:test";
import { seriesTagGroups, seriesTags } from "@my-better-t-app/backend/series-tags";
import { fireEvent, render, within } from "@testing-library/react/pure";
import { createElement, useState } from "react";
import { cycleTag, parseSeriesTags, seriesCatalogArgs } from "@/lib/comic/series-sort";
import { searchSeriesTags } from "@/lib/comic/series-tag-search";
import { setupReaderTests } from "../reader/reader-test-utils";
import { watchTagCounts, withTagCounts } from "./discover-test-utils";
import { ActiveSeriesTags, SeriesTagPanel } from "./series-tag-filter";

setupReaderTests();

test("le panneau se limite au bas de la colonne à l’approche du pied de page", () => {
  const ui = render(withTagCounts(createElement(SeriesTagPanel, { tags: [], onChange: () => {} }), () => watchTagCounts()));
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

  const counts = Object.fromEntries(seriesTags.map(tag => [tag, 1]));
  const ui = render(withTagCounts(createElement(Filters), () => watchTagCounts(counts)));
  const panel = within(ui.getByRole("complementary", { name: "Filtrer les séries par tags" }));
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
});

test("les compteurs cumulent les pages, conservent les tags actifs et suivent les inclusions, exclusions et formats", () => {
  function Filters() {
    const [tags, onChange] = useState([]);
    return createElement(SeriesTagPanel, { tags, onChange, format: "webtoon" });
  }
  const ui = render(withTagCounts(createElement(Filters), ({ tags, excludedTags, webtoon, paginationOpts }) => {
    if (webtoon === undefined) return watchTagCounts({ Action: 5, Humour: 8, Aventure: 2 });
    expect(webtoon).toBe(true);
    if (tags) return watchTagCounts({ Action: 3, Humour: 1 });
    if (excludedTags) return watchTagCounts({ Humour: 2, Aventure: 1 });
    return paginationOpts.cursor ? watchTagCounts({ Humour: 1, Action: 2 }) : watchTagCounts({ Humour: 2, Action: 1, Aventure: 1 }, "suite");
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
});

test("un lien vers un tag qui n’est plus utilisé permet toujours de retirer le filtre", () => {
  const changes = [];
  const ui = render(withTagCounts(createElement(SeriesTagPanel, {
    tags: ["-Sport"], onChange: next => changes.push(next),
  }), () => watchTagCounts({ Action: 2 })));
  const button = ui.getByRole("button", { name: "Sport" });
  expect(button.title).toBe("0 série");
  fireEvent.click(button);
  expect(changes).toEqual([[]]);
});
