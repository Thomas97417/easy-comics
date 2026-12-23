import { expect, test } from "bun:test";
import { fireEvent, render, within } from "@testing-library/react/pure";
import { createElement, useState } from "react";
import { chapterRangeLabel, criteriaSearch, parseSeriesCriteria } from "@/lib/comic/series-criteria";
import { coversSeriesFilters, seriesCatalogArgs } from "@/lib/comic/series-sort";
import { setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";
import { ActiveSeriesCriteria, SeriesCriteriaMenu } from "./series-criteria-menu";

setupProjectDom();

test("les liens préservent les critères valides et ignorent les intervalles incohérents", () => {
  const criteria = { releaseStatus: "Terminée", minChapters: 2, maxChapters: 35 };
  expect(parseSeriesCriteria(criteriaSearch(criteria))).toEqual(criteria);
  expect(parseSeriesCriteria({ minChapitres: "50" })).toEqual({ minChapters: 50 });
  expect(parseSeriesCriteria({ statut: "Inconnu", minChapitres: -5, maxChapitres: 3.2 })).toEqual({});
  expect(parseSeriesCriteria({ minChapitres: 5, maxChapitres: 4, statut: "En pause" })).toEqual({ releaseStatus: "En pause" });
  expect(chapterRangeLabel({ minChapters: 1, maxChapters: 1 })).toEqual("1 chapitre");
  expect(coversSeriesFilters(criteria, { ...criteria, minChapters: 4 })).toBe(true);
  expect(coversSeriesFilters(criteria, { ...criteria, maxChapters: 40 })).toBe(false);
  expect(coversSeriesFilters(criteria, { ...criteria, releaseStatus: "En cours" })).toBe(false);
  const common = { ...criteria, webtoon: false, excludedTags: ["Sport"] };
  expect(seriesCatalogArgs("titre", ["Action", "-Sport"], "planches", criteria)).toEqual({
    catalog: { ...common, sort: "titre", tags: ["Action"] }, featured: common,
  });
});

test("aucune requête pendant la saisie, validation des bornes et retrait indépendant des filtres", async () => {
  const changes = [];
  function Filters() {
    const [value, set] = useState({});
    const props = { value, onChange: next => { set(next); changes.push(next); } };
    return createElement("div", null, createElement(SeriesCriteriaMenu, props), createElement(ActiveSeriesCriteria, props));
  }
  const ui = render(createElement(Filters));
  const open = async () => {
    fireEvent.click(ui.getByRole("button", { name: "Filtrer par statut et nombre de chapitres" }));
    return within(await ui.findByRole("dialog"));
  };
  let menu = await open();
  fireEvent.click(menu.getByRole("radio", { name: "Terminée" }));
  const apply = () => menu.getByRole("button", { name: "Appliquer" });
  const min = menu.getByLabelText("Minimum");
  const max = menu.getByLabelText("Maximum");
  const type = (input, value) => {
    input.focus();
    fireEvent.input(input, { target: { value } });
    fireEvent.keyUp(input, { key: value.at(-1) });
  };
  type(min, "0");
  expect(apply().disabled).toBe(true);
  type(min, "50");
  type(max, "10");
  expect(apply().disabled).toBe(true);
  expect(menu.getByRole("alert").textContent).toContain("minimum");
  type(max, "80");
  expect(changes).toEqual([]);
  fireEvent.click(apply());
  expect(changes).toEqual([{ releaseStatus: "Terminée", minChapters: 50, maxChapters: 80 }]);
  fireEvent.click(ui.getByRole("button", { name: "Retirer le filtre Terminée" }));
  expect(changes.at(-1)).toEqual({ minChapters: 50, maxChapters: 80 });
  menu = await open();
  fireEvent.click(menu.getByRole("button", { name: "Au moins 50 chapitres" }));
  expect(menu.getByLabelText("Maximum").value).toBe("");
  fireEvent.click(menu.getByRole("button", { name: "Fermer les filtres" }));
  expect(changes).toHaveLength(2);
  menu = await open();
  expect(menu.getByLabelText("Maximum").value).toBe("80");
  fireEvent.click(menu.getByRole("button", { name: "Réinitialiser" }));
  fireEvent.click(apply());
  expect(ui.queryByRole("group", { name: "Filtres actifs" })).toBeNull();
});
