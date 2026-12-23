import { expect, test } from "bun:test";
import { fireEvent, render, within } from "@testing-library/react/pure";
import { createElement, useState } from "react";
import { setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";
import { watchTagCounts, withTagCounts } from "../discover/discover-test-utils";
import { SeriesTagFilter } from "../discover/series-tag-filter";
import { SeriesTagPicker } from "./series-tag-picker";
import { SeriesTagSourceContext } from "./use-series-tag-counts";

setupProjectDom();

test("sur mobile, ajouter un tag réutilise les cartes mais retirer un filtre peut nécessiter un nouveau décompte", async () => {
  const requests = new Set();
  const source = {
    filters: { tags: ["Action"], webtoon: false }, status: "Exhausted",
    results: [{ tags: ["Action", "Sport"] }, { tags: ["Action"] }],
  };
  const ui = render(withTagCounts(createElement(SeriesTagSourceContext, { value: source },
    createElement(SeriesTagFilter, { tags: ["Action"], format: "planches", onChange: () => {} })),
  ({ tags, excludedTags, webtoon }) => {
    requests.add(JSON.stringify([tags, excludedTags, webtoon]));
    if (webtoon === undefined) return watchTagCounts({ Action: 6, Sport: 4 });
    expect(webtoon).toBe(false);
    expect(excludedTags).toEqual(["Action"]);
    return watchTagCounts({ Sport: 2 });
  }));
  fireEvent.click(ui.getByRole("button", { name: "Filtrer les séries par tags" }));
  const dialog = within(await ui.findByRole("dialog"));
  const button = name => dialog.getByRole("button", { name });
  expect(button("Action").title).toBe("2 séries");
  fireEvent.click(button("Sport"));
  expect(button("Action").title).toBe("1 série");
  fireEvent.click(button("Sport"));
  expect(button("Sport").title).toBe("0 série");
  fireEvent.click(button("Sport"));
  expect(requests.size).toBe(1);
  fireEvent.click(button("Action"));
  expect(button("Sport").title).toBe("2 séries");
  expect(requests.size).toBe(2);
});

test("la recherche mobile suit les trois états et ne valide les exclusions qu’à la confirmation", async () => {
  const changes = [];
  const ui = render(withTagCounts(createElement(SeriesTagFilter, {
    tags: ["Action"], format: "planches", onChange: tags => changes.push(tags),
  }), ({ tags, excludedTags, webtoon }) => {
    if (webtoon === undefined) return watchTagCounts({ Action: 4, Yōkai: 5 });
    expect(webtoon).toBe(false);
    if (excludedTags) return watchTagCounts({ Action: 2 });
    return watchTagCounts({ Action: tags?.includes("Yōkai") ? 1 : 3, Yōkai: 1 });
  }));
  fireEvent.click(ui.getByRole("button", { name: "Filtrer les séries par tags" }));
  const dialog = within(await ui.findByRole("dialog"));
  const input = dialog.getByRole("textbox", { name: "Rechercher un tag" });
  const button = name => dialog.getByRole("button", { name });
  input.focus();
  fireEvent.input(input, { target: { value: "yokai" } });
  fireEvent.keyUp(input, { key: "i" });
  fireEvent.click(button("Yōkai"));
  expect(button("Yōkai").title).toBe("1 série");
  fireEvent.click(button("Yōkai"));
  expect(button("Yōkai").title).toBe("0 série");
  expect(button("Retirer l’exclusion du tag Yōkai")).toBeTruthy();
  fireEvent.click(button("Yōkai"));
  expect(button("Yōkai").getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(button("Exclure le tag Action"));
  expect(changes).toEqual([]);
  fireEvent.click(button("Voir les séries"));
  expect(changes).toEqual([["-Action"]]);
});

test("le créateur peut rechercher, cumuler, valider et retirer des tags sans soumettre le formulaire", async () => {
  let submissions = 0;
  function Form() {
    const [value, onChange] = useState(["Aventure", "Shōnen"]);
    return createElement("form", { onSubmit: () => submissions++ }, createElement(SeriesTagPicker, { value, onChange }));
  }
  const ui = render(createElement(Form));
  const button = name => ui.getByRole("button", { name });
  fireEvent.click(button("Modifier les tags (2)"));
  const dialog = within(await ui.findByRole("dialog"));
  fireEvent.click(dialog.getByRole("button", { name: "Sport" }));
  fireEvent.click(dialog.getByRole("button", { name: "Sport" }));
  expect(dialog.getByRole("button", { name: "Sport" }).getAttribute("aria-pressed")).toBe("false");
  for (const tag of ["Action", "Humour"]) fireEvent.click(dialog.getByRole("button", { name: tag }));
  const input = dialog.getByRole("textbox", { name: "Rechercher un tag" });
  input.focus();
  fireEvent.input(input, { target: { value: "zzzzz" } });
  fireEvent.keyUp(input, { key: "z" });
  expect(dialog.getByText("Aucun tag trouvé.")).toBeTruthy();
  fireEvent.input(input, { target: { value: "yokai" } });
  fireEvent.keyUp(input, { key: "i" });
  expect(dialog.getByRole("button", { name: "Yōkai" })).toBeTruthy();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(dialog.getByText("5 tags sélectionnés")).toBeTruthy();
  fireEvent.click(dialog.getByRole("button", { name: "Valider les tags" }));
  await ui.findByRole("button", { name: "Modifier les tags (5)" });
  fireEvent.click(button("Retirer le tag Yōkai"));
  fireEvent.mouseDown(button("Tag principal Aventure"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitemradio", { name: "Shōnen" }));
  expect(await ui.findByRole("button", { name: "Tag principal Shōnen" })).toBeTruthy();
  fireEvent.click(button("Modifier les tags (4)"));
  const reopened = within(await ui.findByRole("dialog"));
  fireEvent.click(reopened.getByRole("button", { name: "Tout effacer" }));
  fireEvent.click(reopened.getByRole("button", { name: "Annuler" }));
  expect(await ui.findByRole("button", { name: "Modifier les tags (4)" })).toBeTruthy();
  expect(submissions).toBe(0);
});

test("la sélection est verrouillée pendant l’enregistrement de la série", () => {
  const ui = render(createElement(SeriesTagPicker, { value: ["Manga"], onChange: () => {}, disabled: true }));
  expect(ui.getByRole("button", { name: "Modifier les tags (1)" }).disabled).toBe(true);
  expect(ui.getByRole("button", { name: "Retirer le tag Manga" }).disabled).toBe(true);
});
