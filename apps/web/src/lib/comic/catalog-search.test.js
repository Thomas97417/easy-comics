import { expect, test } from "bun:test";
import { seriesTags } from "@my-better-t-app/backend/series-tags";
import { parseCatalogSearch, tagToken } from "./catalog-search";
import { tagDirectory, tagFromSlug, tagSlug, tagTotals } from "./tag-directory";
import { parseSeriesCriteria } from "./series-criteria";
import { filterSeries } from "@my-better-t-app/backend/series-tags";

test("les opérateurs combinent tags, exclusions, statut et bornes inclusives", () => {
  const draft = parseCatalogSearch('Tag:shonen genre: fantastique -tag: "Tranche de vie" chapitre : >= 50 chapitres:<100 pages: > 60 statut:en pause');
  expect(draft.ready).toBe(true);
  expect(draft.search).toEqual({ vue: "series", tags: "Shōnen,Fantastique,-Tranche de vie", minChapitres: 50, maxChapitres: 99, minPages: 61, statut: "En pause" });
  expect(parseCatalogSearch("tag:shounen tag:Shōnen pages:=60").search).toEqual({ vue: "series", tags: "Shōnen", minPages: 60, maxPages: 60 });
  expect(parseCatalogSearch('statut:"Terminée" chapitres:<=10').search).toEqual({ vue: "series", statut: "Terminée", maxChapitres: 10 });
  expect(parseCatalogSearch('tag:sf tag:"slice of life"').search.tags).toBe("Science-fiction,Tranche de vie");
  expect(parseCatalogSearch("tag:action tag:sho").query).toBe("sho");
  expect(parseCatalogSearch("tag:action -tag:Action").error).toBeTruthy();
  expect(parseCatalogSearch("chapitres:>=80 chapitres:<=50").error).toBeTruthy();
  expect(parseCatalogSearch("pages:0").error).toBeTruthy();
  expect(parseCatalogSearch("Une aventure").active).toBe(false);
  expect(parseCatalogSearch("tag:inconnu").ready).toBe(false);
});

test("chaque tag possède une URL unique et reste saisissable entre guillemets", () => {
  expect(tagSlug("Isekai")).toBe("isekai");
  for (const tag of seriesTags) {
    expect(tagFromSlug(tagSlug(tag))).toBe(tag);
    expect(parseCatalogSearch(tagToken(tag)).search.tags).toBe(tag);
  }
  expect(tagFromSlug("tag-inconnu")).toBeUndefined();
});

test("l’annuaire fusionne les lots et ignore les tags sans série publique", async () => {
  const counts = await tagTotals(async cursor => cursor
    ? { page: [{ tag: "Action", count: 2 }], isDone: true, continueCursor: "" }
    : { page: [{ tag: "Action", count: 1 }, { tag: "Sport", count: 2 }], isDone: false, continueCursor: "suite" });
  const result = tagDirectory(counts, new Map([["Sport", 7], ["Isekai", 2]]));
  expect(result).toEqual([{ tag: "Action", count: 3, views: 0 }, { tag: "Sport", count: 2, views: 7 }]);
});

test("les filtres de pages écartent les séries sans planches, même avec seulement un maximum", () => {
  const items = [{ tags: [], chapterCount: 2, publicPageCount: 20 }, { tags: [], chapterCount: 1, webtoon: true }];
  expect(filterSeries(items, parseSeriesCriteria({ maxPages: "20" }))).toEqual(items.slice(0, 1));
  expect(parseSeriesCriteria({ minPages: 40, maxPages: 5 })).toEqual({});
});
