import { expect, test } from "bun:test";
import { newPage, newText } from "../model";
import { joinDialogue, splitDialogue } from "./double";
import { bubbleLayout } from "./layout";
import { bubbleLettering } from "./lettering";
import { dialogueWords } from "./line-breaks";
import { classicBubbleStyle } from "./style";

const bubble = newText(newPage("Test"), "bubble");
function lettering(text, shape, options = {}, stroke = 0) {
  const layer = {
    ...bubble, text, fontSize: 20, width: 240, height: 126, ...options,
    bubbleStyle: { ...classicBubbleStyle, shape, tailShape: "none", ...options.bubbleStyle },
  };
  const ctx = {
    measureText(text) {
      const size = parseFloat(this.font.match(/(\d+)px/)[1]);
      return {
        width: text.length * size / 2,
        actualBoundingBoxLeft: 0, actualBoundingBoxRight: text.length * size / 2,
        actualBoundingBoxAscent: size * 0.7, actualBoundingBoxDescent: size * 0.2,
      };
    },
  };
  return bubbleLettering(ctx, layer, bubbleLayout(layer), stroke);
}

test("les lignes épousent la bulle et gardent les sauts de ligne de l’auteur", () => {
  for (const shape of ["oval", "rounded", "cloud", "burst", "manga"]) {
    const { rows } = lettering("Et si\non partait ce soir\nensemble ?", shape, { height: 100 });
    expect(rows.map((row) => row.text)).toEqual(["Et si", "on partait ce soir", "ensemble ?"]);
    expect(rows[1].width).toBeGreaterThan(rows[0].width);
    expect(rows[0].width).toBeCloseTo(rows[2].width);
  }
  expect(lettering("Un\n\nDeux", "oval").rows.map((row) => row.text)).toEqual(["Un", "", "Deux"]);
});

test("les deux répliques restent de part et d’autre du raccord et partagent la même taille", () => {
  const { rows, font } = lettering("Hé !\n\nTu ne devineras jamais ce qui vient de se passer.", "double");
  expect(rows.length).toBeGreaterThan(2);
  expect(rows[0].text).toBe("Hé !");
  expect(rows[0].x).toBeGreaterThan(120);
  const size = parseFloat(font.match(/(\d+)px/)[1]);
  for (const row of rows.slice(1)) {
    expect(row.x + row.text.length * size / 2).toBeLessThan(120);
  }
  expect(rows.slice(1).map(row => row.text).join(" ")).toBe("Tu ne devineras jamais ce qui vient de se passer.");
});

test("les répliques restent dans leur moitié quand les deux bulles sont superposées verticalement", () => {
  const lobes = [
    { x: 0.1, y: 0.55, width: 0.8, height: 0.45 },
    { x: 0, y: 0, width: 1, height: 0.65 },
  ];
  const { rows } = lettering("En bas\n\nEn haut", "double", { height: 320, bubbleStyle: { lobes } });
  expect(rows.map(row => row.text)).toEqual(["En bas", "En haut"]);
  expect(rows[0].y).toBeGreaterThan(320 * 0.65);
  expect(rows[1].y).toBeLessThan(320 * 0.55);
});

test("la séparation manuelle préserve les paragraphes et les répliques vides", () => {
  expect(splitDialogue("Tu entends ? Ça recommence.")).toEqual(["Tu entends ?", "Ça recommence."]);
  expect(splitDialogue("Hein ?")).toEqual(["Hein ?", ""]);
  for (const pair of [["", "Là !"], ["Une\n\nDeux", "Trois\nQuatre"], ["Une", ""]]) {
    const { text, dialogueBreak } = joinDialogue(...pair);
    expect(splitDialogue(text, dialogueBreak)).toEqual(pair);
  }
});

test("évite une dernière ligne d’un mot et les signes de ponctuation isolés", () => {
  const { rows } = lettering("Dans le ciel de la nuit", "rectangle");
  expect(rows.map((row) => row.text)).toEqual(["Dans le ciel", "de la nuit"]);
  expect(dialogueWords("« Salut ! » Et toi ?").map((word) => word.text)).toEqual(["« Salut ! »", "Et", "toi ?"]);
});

test("l’ovale utilise le milieu pour une réplique large et réserve la place du trait", () => {
  const text = "Tu l’as entendu ?";
  const { rows, font } = lettering(text, "oval");
  expect(rows).toHaveLength(1);
  expect(font).toContain("20px");
  expect(rows[0].x).toBeCloseTo((240 - text.length * 10) / 2);
  const left = lettering(text, "oval", { align: "left", verticalAlign: "top" }, 3).rows[0];
  const right = lettering(text, "oval", { align: "right", verticalAlign: "bottom" }, 3).rows.at(-1);
  expect(left.y).toBeLessThan(right.y);
  expect(left.width).toBeLessThan(rows[0].width);
  expect(left.x).toBeCloseTo(120 - left.width / 2);
  expect(right.x + right.text.length * 10).toBeCloseTo(120 + right.width / 2);
});

test("même un mot plus large que la bulle à la taille minimale reste visible", () => {
  const text = "A".repeat(300);
  const { rows } = lettering(text, "rounded", { width: 90 });
  expect(rows[0].text).toBe(text);
  expect(rows[0].width).toBeGreaterThan(0);
  expect(rows[0].width).toBeLessThan(90);
});
