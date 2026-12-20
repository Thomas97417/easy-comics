import { expect, test } from "bun:test";
import { act, fireEvent, render } from "@testing-library/react/pure";
import { createElement, useState } from "react";
import { useComicLayers } from "@/hooks/use-comic-layers";
import { effects, newEffect, newSound, sounds } from "@/lib/comic/graphics/styles";
import { newPage, newPanel, newText } from "@/lib/comic/model";
import { setupProjectDom } from "../projects/project-tabs-test-utils";
import { PropertiesHeader } from "./properties-header";

setupProjectDom();

function header(page, webtoon = false) {
  let editor;
  const protectedIds = new Set();
  function Inspector() {
    const [current, setPage] = useState(page);
    editor = {
      ...useComicLayers(current, setPage, protectedIds),
      comic: { webtoon }, page: current,
      updatePage: patch => setPage(previous => ({ ...previous, ...patch })),
    };
    return createElement(PropertiesHeader, { editor, key: editor.layer?.id ?? editor.group?.id ?? page.id });
  }
  const ui = render(createElement(Inspector));
  const select = (...entries) => act(() => editor.selectEntries(entries.map(entry => entry.id)));
  const button = name => ui.getByRole("button", { name });
  return { ui, select, button };
}

test("le nom se modifie au clic, sans doubler le type ni accepter un nom vide", () => {
  const page = newPage("Ouverture");
  const bubble = newText(page, "bubble");
  page.layers = [bubble];
  const { ui, select, button } = header(page);
  expect(button("Renommer la page · Ouverture")).toBeTruthy();
  select(bubble);
  expect(ui.getAllByText("Bulle")).toHaveLength(1);
  expect(ui.getByText("330 × 140 px")).toBeTruthy();

  function edit(value, key) {
    fireEvent.click(button("Renommer le calque · Bulle"));
    const input = ui.getByRole("textbox", { name: "Nom du calque" });
    expect(document.activeElement).toBe(input);
    fireEvent.input(input, { target: { value } });
    fireEvent.keyDown(input, { key });
  }
  edit("Abandon", "Escape");
  edit("   ", "Enter");
  edit("  Réplique  ", "Enter");
  expect(button("Renommer le calque · Réplique")).toBeTruthy();
  expect(ui.getByText("Bulle")).toBeTruthy();
  fireEvent.click(button("Verrouiller · Réplique"));
  expect(ui.queryByRole("button", { name: /Renommer/ })).toBeNull();
  const unlock = button("Déverrouiller · Réplique");
  expect(unlock.getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(unlock);
  expect(button("Renommer le calque · Réplique")).toBeTruthy();
});

test("les vignettes distinguent les types de calque et la séquence", () => {
  const page = newPage("Prologue");
  const image = { ...newPanel(page), kind: "image", source: "/dessin.png", fit: "cover" };
  page.layers = [newPanel(page), newText(page, "text"), newSound(page, sounds[0]), newEffect(page, effects[0]), image];
  const { ui, select, button } = header(page, true);
  expect(button("Renommer la séquence · Prologue")).toBeTruthy();
  for (const [i, label] of ["Case", "Texte", "Onomatopée", "Effet graphique", "Image"].entries()) {
    select(page.layers[i]);
    expect(ui.getByText(label)).toBeTruthy();
  }
  expect(ui.container.querySelector("img").getAttribute("src")).toBe(image.source);
});

test("les groupes conservent leur verrouillage et les sélections respectent les limites de la case", () => {
  const page = newPage("Ouverture");
  const frame = newPanel(page, { x: 0, y: 0, width: 120, height: 100 });
  const text = newText(page, "text");
  const group = { kind: "group", id: "cadre", name: "Décor", panel: true, locked: true, layers: [frame, text] };
  const other = newPanel(page, { x: 120, y: 0, width: 80, height: 100 });
  page.layers = [group, other];
  const { ui, select, button } = header(page);
  select(text);
  expect(button("Verrouillé par le groupe · Texte").disabled).toBe(true);
  expect(ui.queryByRole("button", { name: /Renommer/ })).toBeNull();
  select(group);
  expect(ui.getByText("2 calques")).toBeTruthy();
  expect(ui.getByText("120 × 100 px")).toBeTruthy();
  fireEvent.click(button("Déverrouiller · Décor"));
  fireEvent.click(button("Renommer le groupe · Décor"));
  fireEvent.blur(ui.getByLabelText("Nom du groupe"), { target: { value: "Fond" } });
  expect(button("Renommer le groupe · Fond")).toBeTruthy();
  select(group, other);
  expect(ui.getByText("3 calques sélectionnés")).toBeTruthy();
  expect(ui.getByText("200 × 100 px")).toBeTruthy();
  expect(ui.queryByRole("button")).toBeNull();
});
