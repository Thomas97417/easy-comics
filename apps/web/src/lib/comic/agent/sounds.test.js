import { expect, test } from "bun:test";
import { soundExamples } from "@my-better-t-app/backend/sound-catalog";
import { newPage } from "../model";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { compose } from "./compose";

const page = newPage("Sur les rails");
const comic = { title: "L’arrivée", pages: [page] };
const scope = { active: page.id, selection: [] };
const plan = (...commands) => ({ message: "Freinage", commands: commands.map(c => ({ pageId: page.id, ...c })) });
const text = "Ksss… TCHÎÎÎ !";
const add = { tool: "addSound", id: "frein", text };
const update = (id, patch) => ({ tool: "updateLayer", id, patch });

test("les 48 styles s’appliquent en création et en retouche sans copier le mot de la galerie", () => {
  const create = plan(...soundExamples.map(({ id }) => ({ ...add, preset: id, id })));
  const layers = compose(comic, scope, create, new Map()).pages[0].layers;
  const edits = plan(...layers.map(({ id }, index) => update(id, { soundPreset: soundExamples.at(index - 1).id })));
  const current = { ...comic, pages: [{ ...page, layers }] };
  const changed = compose(current, scope, edits, new Map()).pages[0].layers;
  for (const [index, { preset }] of soundExamples.entries()) {
    const expected = { ...preset, text, name: text };
    expect(layers[index]).toMatchObject(expected);
    expect(changed[(index + 1) % layers.length]).toMatchObject(expected);
  }
});

test("un son sans modèle conserve ses réglages et sa ponctuation après sauvegarde et réécriture", async () => {
  const settings = {
    font: "permanent-marker", color: "#b74216", rotation: -14, opacity: 85,
    textStroke: { enabled: true, color: "#fefbec", width: 7 },
    sound: { bend: -14, taper: 22, slant: 18, depth: 5, shadow: "#221103" },
  };
  const bounds = { x: 70, y: 80, width: 560, height: 141 };
  const proposal = plan({ ...add, bounds, ...settings });
  const preview = compose(comic, scope, proposal, new Map(), true);
  const created = compose(comic, scope, proposal, new Map(), false, preview);
  const saved = await decodeComicFile(encodeComicFile(created.comic));
  const [layer] = saved.pages[0].layers;
  expect(layer).toMatchObject({ text, name: text, ...bounds, ...settings });
  const next = "tchik… tchik…";
  const changed = compose(saved, scope, plan(update(layer.id, { text: next })), new Map());
  expect(changed.pages[0].layers[0]).toEqual({ ...layer, text: next, name: next });
});

test("les réglages explicites priment sur un style et les anciens plans restent lisibles", () => {
  const layer = compose(comic, scope, plan({ ...add, preset: "chut" }, update(add.id, {
    soundPreset: "webtoon-pas", font: "kalam", color: "#aaaaaa",
    sound: { depth: 0 }, textStroke: { width: 0 },
  })), new Map()).pages[0].layers[0];
  expect(layer).toMatchObject({
    text, font: "kalam", color: "#aaaaaa", textStroke: { enabled: false, width: 0 },
    sound: { bend: -6, depth: 0 },
  });
});
