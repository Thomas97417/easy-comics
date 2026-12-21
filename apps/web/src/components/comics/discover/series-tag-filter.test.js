import { expect, test } from "bun:test";
import { seriesTags } from "@my-better-t-app/backend/series-tags";
import { fireEvent, render, within } from "@testing-library/react/pure";
import { createElement, useState } from "react";
import { parseSeriesTags } from "@/lib/comic/series-sort";
import { searchSeriesTags } from "@/lib/comic/series-tag-search";
import { setupReaderTests } from "../reader/reader-test-utils";
import { ActiveSeriesTags, SeriesTagPanel } from "./series-tag-filter";

setupReaderTests();

test("le panneau se limite au bas de la colonne à l’approche du pied de page", () => {
  const ui = render(createElement(SeriesTagPanel, { tags: [], onChange: () => {} }));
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

test("les tags de différentes catégories se cumulent et les raccourcis mobiles suivent la sélection", () => {
  function Filters() {
    const [tags, onChange] = useState(["Enquête"]);
    return createElement("div", null,
      createElement(SeriesTagPanel, { tags, onChange }),
      tags.length > 0 && createElement("section", { "aria-label": "Mobile" }, createElement(ActiveSeriesTags, { tags, onChange })));
  }

  const ui = render(createElement(Filters));
  const panel = within(ui.getByRole("complementary", { name: "Filtrer les séries par tags" }));
  const button = name => panel.getByRole("button", { name });
  expect(button("Enquête").getAttribute("aria-pressed")).toBe("true");
  for (const tag of ["Action", "Science-fiction", "Aventure"]) fireEvent.click(button(tag));
  fireEvent.click(button("Fantasy et magie"));
  fireEvent.click(button("Isekai"));
  expect(panel.getByText("5 tags sélectionnés")).toBeTruthy();
  const mobile = within(ui.getByRole("region", { name: "Mobile" }));
  fireEvent.click(mobile.getByRole("button", { name: "Retirer le tag Action" }));
  expect(button("Action").getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(button("Enquête"));
  expect(mobile.queryByRole("button", { name: "Retirer le tag Enquête" })).toBeNull();
  fireEvent.click(button("Tout effacer"));
  expect(ui.queryByRole("group", { name: "Tags sélectionnés" })).toBeNull();
});
