import { expect, test } from "bun:test";
import { createDiscoverHistory, restoreDiscoverPosition } from "@/lib/comic/discover-history";
import { withDom } from "./discover-test-utils";

function location(pathname, index, key = String(index)) {
  return { pathname, state: { __TSR_key: key, __TSR_index: index } };
}

test("le retour traverse une fiche et plusieurs chapitres sans confondre deux visites du même catalogue", () => {
  withDom(() => {
    const history = createDiscoverHistory();
    const catalog = location("/decouvrir", 0);
    const series = location("/series/abc", 1);
    const chapter = location("/publications/1", 2);
    const next = location("/publications/2", 3);
    const visit = { readers: new Set(), index: 0, search: { vue: "series", tri: "titre" } };
    history.remember(catalog, visit);
    const go = (fromLocation, toLocation) => history.navigate({ fromLocation, toLocation });
    go(catalog, series);
    go(series, chapter);
    go(chapter, next);
    expect(history.origin(next)).toBe(visit);
    go(next, catalog);
    expect(history.find(catalog)).toBe(visit);
    expect(history.find(location("/decouvrir", 0, "nouvelle"))).toBeUndefined();
    const home = location("/", 1, "accueil");
    const other = location("/publications/1", 2, "autre");
    go(catalog, home);
    go(home, other);
    expect(history.origin(other)).toBeUndefined();
  });
});

test("la carte ouverte garde son décalage après un changement de largeur, avec repli si elle disparaît", () => {
  withDom(() => {
    document.body.innerHTML = '<div data-discover-results><div><a href="/publications/1">Lire</a></div></div>';
    const link = document.querySelector("a");
    link.focus();
    window.scrollY = 850;
    link.parentElement.getBoundingClientRect = () => ({ top: 100, bottom: 400 });
    const history = createDiscoverHistory();
    const fromLocation = location("/decouvrir", 0);
    const visit = { readers: new Set(), index: 0 };
    history.remember(fromLocation, visit);
    history.navigate({ fromLocation, toLocation: location("/publications/1", 1) });
    window.scrollY = 25;
    window.scrollTo = ({ top }) => { window.scrollY = top; };
    link.parentElement.getBoundingClientRect = () => ({ top: 1175 });
    restoreDiscoverPosition(visit.position);
    expect(window.scrollY).toBe(1100);
    link.remove();
    restoreDiscoverPosition(visit.position);
    expect(window.scrollY).toBe(850);
  });
});

test("la flèche du lecteur retrouve la collection d’origine après plusieurs changements de chapitre", () => {
  const history = createDiscoverHistory();
  const search = { vue: "collections", collection: "albums" };
  const shelf = { ...location("/bibliotheque", 4), search };
  const series = location("/series/abc", 5);
  const chapter = location("/publications/1", 6);
  const next = location("/publications/2", 7);
  const go = (fromLocation, toLocation) => history.navigate({ fromLocation, toLocation });
  go(shelf, series);
  go(series, chapter);
  go(chapter, next);
  expect(history.origin(next)).toMatchObject({ index: 4, library: search });
  const other = { ...location("/bibliotheque", 8), search: { vue: "favoris", collection: "albums" } };
  go(next, other);
  const last = location("/publications/3", 9);
  go(other, last);
  expect(history.origin(last).library).toEqual({ vue: "favoris" });
  expect(history.origin(next).library).toEqual(search);
});
