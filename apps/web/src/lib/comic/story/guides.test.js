import { expect, test } from "bun:test";
import { snapCard, storyGuideTargets } from "./guides";
import { cardBox } from "./plan";

const card = { id: "moving", x: 0, y: 0 };
const size = { width: 1200, height: 900 };
function targets(others, scale = 1) {
  return storyGuideTargets([card, ...others], [card], { x: 350, y: 300, scale }, size);
}

test("les bords et les centres de cartes de tailles différentes s’alignent sur deux axes, même hors de l’origine", () => {
  const scene = targets([
    { id: "above", x: -180, y: -290, width: 251 },
    { id: "right", x: 400, y: -65 },
  ]);
  const { patch, guides } = snapCard(card, { x: -158, y: -70 }, undefined, 1, scene);
  expect(patch).toEqual({ x: -160.5, y: -65 });
  expect(guides).toContainEqual({ kind: "alignment", axis: "x", position: -54.5, from: -290, to: 69 });
  expect(guides).toContainEqual({ kind: "alignment", axis: "y", position: -65, from: -160.5, to: 612 });
});

test("la tolérance reste de six pixels à l’écran et les cartes hors champ, la fenêtre et la carte déplacée sont ignorées", () => {
  for (const scale of [.5, 1, 1.5]) {
    const scene = targets([{ id: "other", x: 300, y: 120 }], scale);
    const near = snapCard(card, { x: 25, y: 120 + 6 / scale }, undefined, scale, scene);
    expect(near.patch.y).toBe(120);
    const far = snapCard(card, { x: 25, y: 120 + 6.1 / scale }, undefined, scale, scene);
    expect(far.guides).toEqual([]);
  }
  const scene = targets([{ id: "hidden", x: -700, y: 0 }]);
  for (const delta of [{ x: 5, y: 2 }, { x: 248, y: 153 }, { x: -348, y: -296 }]) {
    expect(snapCard(card, delta, undefined, 1, scene)).toEqual({ patch: delta, guides: [] });
  }
});

test("les intervalles égaux sont mesurés entre les vraies limites des cartes, au milieu et en bout de rangée", () => {
  const scene = targets([
    { id: "a", x: -300, y: 0, width: 260 },
    { id: "b", x: 252, y: 0, width: 180 },
  ]);
  const middle = snapCard(card, { x: 4, y: 26 }, undefined, 1, scene);
  expect(middle.patch).toEqual({ x: 0, y: 26 });
  expect(middle.guides[0]).toMatchObject({ kind: "spacing", axis: "x", distance: 40 });
  const end = snapCard(card, { x: 720, y: 4 }, undefined, 1, scene);
  expect(end.patch).toEqual({ x: 724, y: 0 });
  expect(end.guides.some(g => g.kind === "spacing" && g.distance === 292)).toBe(true);
});

test("les quatre coins reprennent les dimensions voisines en conservant le coin opposé", () => {
  const scene = targets([{ id: "reference", x: 450, y: 350, width: 270, height: 180 }]);
  const original = cardBox(card);
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const { patch, guides } = snapCard(card, { x: 54 * x, y: 49 * y }, { x, y }, 1, scene);
    expect(patch).toEqual({ x: x < 0 ? original.width - 270 : 0, y: y < 0 ? original.height - 180 : 0, width: 270, height: 180 });
    expect(guides.filter(g => g.kind === "dimension")).toHaveLength(2);
  }
});

test("un bord impossible à atteindre ne crée aucun faux repère de taille", () => {
  const scene = targets([{ id: "other", x: 159, y: 177.5 }]);
  const { patch, guides } = snapCard(card, { x: -52, y: 42.6 }, { x: 1, y: 1 }, 1, scene);
  expect(patch).toEqual({ x: 0, y: 0, width: 160, height: 177 });
  expect(guides).toEqual([]);
});
