import { expect, test } from "bun:test";
import { colorPalettes, hexColor, pageColors, sampleColor, uniqueColors } from "./colors";
import { newPage, newPanel, newText } from "./model";

test("les nuances du nuancier ont un format commun et sont dédoublonnées", () => {
  expect(hexColor(" A3F ")).toBe("#aa33ff");
  expect(hexColor("#00cC17")).toBe("#00cc17");
  expect(uniqueColors(["#abc", "#AABBCC", "#12G", "transparent", null, "#12345"])).toEqual(["#aabbcc"]);
  for (const { colors } of colorPalettes) expect(uniqueColors(colors)).toEqual(colors);
});

test("la palette de page réunit les couleurs du papier et des calques visibles dans les groupes", () => {
  const page = newPage("Cité");
  const title = {
    ...newText(page, "text"), color: "#333", textStroke: { enabled: true, color: "#ea3254" },
    sound: { shadow: "#670000" },
  };
  page.layers = [
    { kind: "group", layers: [newPanel(page), title, { ...newText(page, "text"), hidden: true, color: "#000" }] },
    { ...newPanel(page), kind: "effect", effect: { color: "#123" } },
  ];
  expect(pageColors(page)).toEqual(["#ffffff", "#f3f0fa", "#191820", "#333333", "#ea3254", "#670000", "#112233"]);
});

test("la pipette trouve le pixel réel dans une vue décalée et réduite, y compris au bord", () => {
  const canvas = {
    width: 1080, height: 4000,
    getBoundingClientRect: () => ({ left: 40, top: 20, width: 135, height: 500 }),
    getContext: () => ({ getImageData: (x, y) => ({ data: [x % 256, y % 256, 2, 255] }) }),
  };
  expect(sampleColor(canvas, 43, 21)).toEqual({ x: 24, y: 8, color: "#180802" });
  expect(sampleColor(canvas, 174.99, 519.99)).toEqual({ x: 1079, y: 3999, color: "#379f02" });
  expect(sampleColor(canvas, 175, 20)).toBeUndefined();
  expect(sampleColor(canvas, 40, 19.9)).toBeUndefined();
  expect(sampleColor({ ...canvas, getContext: () => null }, 40, 20)).toBeUndefined();
});
