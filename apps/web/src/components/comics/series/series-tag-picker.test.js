import { expect, test } from "bun:test";
import { fireEvent, render } from "@testing-library/react/pure";
import { createElement, useState } from "react";
import { setupReaderTests } from "../reader/reader-test-utils";
import { SeriesTagPicker } from "./series-tag-picker";

setupReaderTests();

test("le sélecteur bloque le quatrième tag et permet de remplacer un tag sans soumettre le formulaire", () => {
  let submissions = 0;
  function Form() {
    const [value, onChange] = useState([]);
    return createElement("form", { onSubmit: () => submissions++ }, createElement(SeriesTagPicker, { value, onChange }));
  }
  const ui = render(createElement(Form));
  const button = (name) => ui.getByRole("button", { name });
  for (const tag of ["Action", "Aventure", "Science-fiction"]) fireEvent.click(button(tag));
  expect(ui.getByRole("status").textContent).toContain("3 / 3");
  expect(button("Humour").disabled).toBe(true);
  expect(button("Action").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Action"));
  expect(button("Humour").disabled).toBe(false);
  fireEvent.click(button("Humour"));
  expect(button("Action").getAttribute("aria-pressed")).toBe("false");
  expect(button("Humour").getAttribute("aria-pressed")).toBe("true");
  expect(submissions).toBe(0);
});
