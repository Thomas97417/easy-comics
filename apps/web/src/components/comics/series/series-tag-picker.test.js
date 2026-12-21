import { expect, test } from "bun:test";
import { fireEvent, render, within } from "@testing-library/react/pure";
import { createElement, useState } from "react";
import { setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";
import { SeriesTagPicker } from "./series-tag-picker";

setupProjectDom();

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
