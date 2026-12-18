import { expect, test } from "bun:test";
import { flexibleCut, saferCut } from "./panorama";
import { fitLettering } from "./placement";

function surface() {
  return {
    width: 100, height: 100, scaleX: 1, scaleY: 1,
    occupied: new Uint8Array(10000), background: new Uint8ClampedArray(40000),
  };
}
const label = {
  kind: "text", x: 45, y: 30, width: 40, height: 20, fontSize: 16, rotation: 0,
  text: "BAM", fill: "transparent", sound: { bend: 10 },
};
const ink = l => [-.4, 0, .4].map(f => ({ x: f * l.width, y: 0, light: 255 }));
const frame = { x: 0, y: 0, width: 100, height: 100, rotation: 0 };

test("un lettrage rogné par une diagonale est replacé dans le masque, sans changer le style", () => {
  const s = surface();
  s.mask = new Uint8ClampedArray(40000);
  for (let y = 0; y < 100; y++) for (let x = 0; x < 100 - y; x++) s.mask[(y * 100 + x) * 4 + 3] = 255;
  const result = fitLettering(label, frame, s, ink);
  expect(result.reason).toBe("texte rogné");
  expect(result.problem).toBe("");
  expect(result.layer.sound).toEqual(label.sound);
  expect(result.layer.x + result.layer.width * .9 + result.layer.y + result.layer.height / 2).toBeLessThan(100);
  expect(label.x).toBe(45);
});

test("un débordement voulu reste visible sans franchir la limite de la page", () => {
  const panel = { ...frame, y: 38, height: 62 };
  const above = { ...label, overflow: true };
  expect(fitLettering(above, panel, surface(), ink).layer).toBe(above);
  const clipped = fitLettering({ ...above, x: 82 }, panel, surface(), ink);
  expect(clipped.problem).toBe("");
  expect(clipped.layer.x + clipped.layer.width * .9).toBeLessThan(100);
});

test("le placement évite les textes et le point d’impact et signale les impasses", () => {
  const s = surface();
  for (const [rank, reason] of [[1, "point d’impact masqué"], [2, "chevauchement"]]) {
    s.occupied[4065] = rank;
    const moved = fitLettering(label, frame, s, ink);
    expect(moved.reason).toBe(reason);
    expect(moved.problem).toBe("");
  }
  s.occupied.fill(2);
  expect(fitLettering(label, frame, s, ink).problem).toBe("chevauchement");
  expect(fitLettering(label, frame, s, () => []).problem).toBe("texte non mesurable");
});

test("un texte blanc sans contour quitte un fond blanc si possible", () => {
  const s = surface();
  s.background.fill(255, 4000 * 4, 4100 * 4);
  const result = fitLettering({ ...label, sound: undefined }, frame, s, ink);
  expect(result.reason).toBe("contraste faible");
  expect(result.problem).toBe("");
  expect(result.layer.y).not.toBe(label.y);
});

test("le panorama garde la gouttière et le sens de lecture en dégageant un sujet contrasté", () => {
  const cut = { from: { x: .75, y: 0 }, to: { x: .25, y: 1 }, gap: 18 };
  const data = new Uint8ClampedArray(40000);
  const pixels = { width: 100, height: 100, data };
  const box = { width: 920, height: 600 };
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  expect(saferCut(cut, pixels, box)).toBe(cut);
  for (let y = 45; y < 55; y++) for (let x = 45; x < 55; x++) data.set([245, 196, 30], 4 * (y * 100 + x));
  const result = saferCut(cut, pixels, box);
  expect(result.gap).toBe(18);
  expect(result.from.x).toBeGreaterThan(result.to.x);
  expect(Math.abs((result.from.x + result.to.x) / 2 - .5)).toBeGreaterThan(.1);
  expect(saferCut(result, pixels, box)).toBe(result);
  expect(flexibleCut("Découpe le panorama en diagonale avec 18 px d’espace. Ajoute une trame à 22 %.")).toBe(true);
  expect(flexibleCut("Découpe le panorama en diagonale à 45°")).toBe(false);
  expect(flexibleCut("Deux parts égales")).toBe(false);
});
