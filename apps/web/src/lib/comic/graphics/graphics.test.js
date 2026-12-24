import { expect, test } from "bun:test";
import { soundExamples } from "@my-better-t-app/backend/sound-catalog";
import { newPage, newPanel } from "../model";
import { insertInPanel } from "../panels/contents";
import { shapes } from "../panels/geometry";
import { paintStack } from "../panels/paint";
import { paintEffect } from "./paint-effect";
import { paintSound } from "./paint-sound";
import { matchesSoundPreset } from "./sound-catalog";
import { effects, newEffect, newSound, sounds } from "./styles";

const page = newPage("Essai");
const frame = { ...newPanel(page), polygon: shapes[4].points };

function recorder() {
  const calls = [];
  const ctx = new Proxy(
    {
      measureText: () => ({
        width: 40,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: 40,
        actualBoundingBoxAscent: 80,
        actualBoundingBoxDescent: 10,
      }),
    },
    {
      get: (target, key) =>
        target[key] ??
        ((...args) => {
          calls.push([key, ...args]);
        }),
    },
  );
  return { calls, ctx };
}

test("les huit effets sont distincts et reproductibles sur toutes les tranches", () => {
  const patterns = effects.map((preset) => {
    const layer = newEffect(page, preset, frame);
    const a = recorder(),
      b = recorder();
    paintEffect(a.ctx, layer);
    paintEffect(b.ctx, layer);
    expect(a.calls).toEqual(b.calls);
    expect(a.calls.some(([op]) => op === "fill" || op === "stroke")).toBe(true);
    return JSON.stringify(a.calls);
  });
  expect(new Set(patterns).size).toBe(8);
});

test("tous les exemples adaptent le texte saisi à la case et dessinent le relief avant les lettres", () => {
  const presets = soundExamples.map(example => example.preset);
  expect(presets).toEqual(expect.arrayContaining(sounds));
  for (const preset of presets) {
    const { ctx, calls } = recorder();
    const layer = { ...newSound(page, preset, frame), text: "ÉCLAT!" };
    expect(matchesSoundPreset(layer, preset)).toBe(true);
    paintSound(ctx, layer);
    const letters = calls.filter(([op]) => op === "fillText").map(([, char]) => char);
    expect(letters.slice(-6).join("")).toBe(layer.text);
    expect(calls.some(([op]) => op === "strokeText")).toBe(true);
    expect(
      calls
        .flat()
        .filter((x) => typeof x === "number")
        .every(Number.isFinite),
    ).toBe(true);
    expect(calls.filter(([op]) => op === "save").length).toBe(calls.filter(([op]) => op === "restore").length);
  }
});

test("le masque limite le dessin de la trame et laisse dépasser le son au-dessus de la bordure", () => {
  const original = globalThis.Path2D;
  const { ctx, calls } = recorder();
  globalThis.Path2D = class {
    moveTo() {}
    lineTo() {}
    closePath() {}
  };
  try {
    const tone = newEffect(page, effects[5], frame);
    const sound = { ...newSound(page, sounds[2], frame), overflow: true };
    const entries = insertInPanel([frame], frame.id, [tone, sound], "case");
    paintStack(ctx, entries, (_, layer) => calls.push([layer.id]));
    const actions = calls.map(([op]) => op);
    expect(actions.indexOf("clip")).toBeLessThan(actions.indexOf(tone.id));
    expect(actions.indexOf("stroke")).toBeGreaterThan(actions.indexOf(tone.id));
    expect(actions.at(-1)).toBe(sound.id);
    expect(actions.filter((op) => op === "save").length).toBe(actions.filter((op) => op === "restore").length);
    const hidden = insertInPanel([{ ...frame, hidden: true }], frame.id, [tone, sound], "case");
    paintStack(ctx, hidden, () => {
      throw Error("La case masquée est encore visible");
    });
  } finally {
    if (original === undefined) delete globalThis.Path2D;
    else globalThis.Path2D = original;
  }
});
