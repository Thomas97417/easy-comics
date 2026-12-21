import { expect, test } from "bun:test";
import { contextSchema } from "@my-better-t-app/backend/agent/commands";
import { reviewPlan, frameKey } from "@my-better-t-app/backend/agent/review";
import { validatePlan, revisePlan } from "@my-better-t-app/backend/agent/validate";
import { soundPresets } from "@my-better-t-app/backend/graphic-presets";
import { bubblePresets } from "../bubbles/presets";
import { joinDialogue, splitDialogue } from "../bubbles/double";
import { effects, newEffect } from "../graphics/styles";
import { flattenLayers } from "../layer-stack";
import { newPage, newPanel, fillFrame } from "../model";
import { insertInPanel } from "../panels/contents";
import { shapes, cuts } from "../panels/geometry";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { compose } from "./compose";
import { readProject } from "./project";
import { organizeStoryboard, storyboardCaseCount } from "./storyboard";

const page = { ...newPage("Page 1"), id: "p" };
const bounds = { x: 100, y: 120, width: 800, height: 500 };
const scope = { active: "p", selection: [] };
const comic = { title: "L’orage", pages: [page] };
const plan = (...commands) => ({ message: "La foudre", commands: commands.map(c => ({ pageId: "p", ...c })) });
const update = (id, patch) => ({ tool: "updateLayer", id, patch });
const layout = { tool: "createLayout", layout: "custom", frames: [{ id: "sky", bounds, shape: "oblique" }] };
const lightning = {
  tool: "addEffect", id: "rays", panelId: "sky", opacity: 60,
  effect: { pattern: "focus", centerX: 38, centerY: 41, color: "#101010", density: 44, weight: 28 },
};
const boom = {
  tool: "addSound", id: "boom", panelId: "sky", text: "KRAK", preset: "crac", overflow: true,
  font: "bangers", color: "#feab00", textStroke: { width: 7, color: "#121212" }, rotation: -12,
  sound: { bend: 24, depth: 8, slant: -4, shadow: "#68eaea" },
};
const cut = { tool: "cutPanel", id: "sky", secondId: "sea", from: cuts[0].from, to: cuts[0].to, gap: 20 };

test("le découpage compte les cases après la coupe sans dupliquer l’illustration", () => {
  const value = plan(layout, { tool: "generateImage", id: "sky", prompt: "Course" }, cut, { ...boom, panelId: "sea" });
  const [sheet] = organizeStoryboard(value.commands, [page]);
  expect(sheet.sections).toHaveLength(1);
  expect(storyboardCaseCount(sheet)).toBe(2);
});

test("les modèles sont tous accessibles et personnalisables sans appel d’illustration", () => {
  const commands = [
    { ...layout, frames: shapes.map(({ id }) => ({ id, bounds, shape: id })) },
    ...effects.map(({ style }) => ({ tool: "addEffect", id: style.pattern, effect: { pattern: style.pattern } })),
    ...Object.entries(soundPresets).map(([id, preset]) => ({ tool: "addSound", preset: id, text: preset.text, id })),
  ];
  const value = plan(...commands);
  const { drawings } = validatePlan(value, readProject(comic, page, new Set()));
  expect(drawings).toHaveLength(0);
  const { layerIds, pages } = compose(comic, scope, value, new Map());
  const byAlias = id => pages[0].layers.find(row => row.id === layerIds.get(id));
  for (const { id, points } of shapes) expect(byAlias(id).polygon).toEqual(id === "rectangle" ? undefined : points);
  for (const { style } of effects) expect(byAlias(style.pattern).effect).toEqual(style);
  for (const [id, preset] of Object.entries(soundPresets)) expect(byAlias(id).sound).toEqual(preset.sound);
});

test("les modèles de bulles et les deux répliques se conservent à la réouverture", async () => {
  const value = plan(...bubblePresets.map(({ id, text }) => ({ tool: "addBubble", id, preset: id, text, bounds })));
  expect(validatePlan(value, readProject(comic, page, new Set())).drawings).toHaveLength(0);
  const created = compose(comic, scope, value, new Map()).comic;
  const double = created.pages[0].layers.find(layer => layer.bubbleStyle.shape === "double");
  Object.assign(double, joinDialogue("Chut…\n\nÉcoute.", "Tu entends ?"));
  const reopened = await decodeComicFile(encodeComicFile(created));
  const layers = reopened.pages[0].layers;
  expect(layers.map(layer => layer.bubbleStyle)).toEqual(bubblePresets.map(preset => preset.appearance.bubbleStyle));
  const saved = layers.find(layer => layer.id === double.id);
  expect(splitDialogue(saved.text, saved.dialogueBreak)).toEqual(["Chut…\n\nÉcoute.", "Tu entends ?"]);
});

test("l’IA place image, effet et onomatopée dans une case, déplace la pile et préserve les réglages à la réouverture", async () => {
  const value = plan(layout, lightning, { tool: "generateImage", id: "cloud", panelId: "sky", prompt: "Nuages" },
    boom, { tool: "moveLayer", id: "rays", targetId: "cloud", side: "above" },
    update("rays", { effect: { weight: 54 }, hidden: true }),
    update("boom", { sound: { taper: 28 }, textStroke: { color: "#101010" } }),
    update("sky", { x: 150 }));
  const images = new Map([["cloud", new Blob(["pixels"], { type: "image/png" })]]);
  expect(reviewPlan(value, page, ["2"]).excluded).toEqual(["2", "4"]);
  const preview = compose(comic, scope, value, images, true);
  const result = compose(comic, scope, value, images, false, preview);
  expect(result.comic).toEqual(preview.comic);
  expect(page.layers).toHaveLength(0);
  const group = result.pages[0].layers[0];
  expect(group.panel).toBe(true);
  const [frame, image, effect, sound] = group.layers;
  expect(frame.polygon).toEqual(shapes[1].points);
  expect(image).toMatchObject({ kind: "image", x: 150, width: 800, source: images.get("cloud") });
  expect(effect).toMatchObject({ kind: "effect", x: 150, opacity: 60, hidden: true, effect: { ...lightning.effect, weight: 54 } });
  expect(sound).toMatchObject({
    kind: "text", font: "bangers", text: "KRAK", rotation: -12, overflow: true, sound: { ...boom.sound, taper: 28 },
    textStroke: { enabled: true, color: "#101010", width: 7 },
  });
  const reopened = await decodeComicFile(encodeComicFile(result.comic));
  const snapshot = contextSchema.parse(readProject(reopened, reopened.pages[0], new Set()));
  expect(snapshot.layers[0].frameId).toBe(frame.id);
  expect(snapshot.layers[3]).toMatchObject({ kind: "effect", locked: false, effect: effect.effect });
  expect(snapshot.layers[4]).toMatchObject({ sound: sound.sound, textStroke: sound.textStroke, overflow: true });
  expect(JSON.stringify(snapshot)).not.toContain("pixels");
  const revised = compose(reopened, scope, plan(update(effect.id, { effect: { pattern: "cross", angle: 12 } }),
    update(sound.id, { text: "BOUM", soundPreset: "boum" }), { tool: "removeFromPanel", id: sound.id }), new Map());
  expect(revised.pages[0].layers[0].layers[2].effect).toMatchObject({ pattern: "cross", angle: 12 });
  expect(revised.pages[0].layers[1]).toMatchObject({
    id: sound.id, name: "BOUM", text: "BOUM", sound: soundPresets.boum.sound, overflow: false,
  });
  expect(organizeStoryboard(value.commands, [page])[0].sections).toHaveLength(1);
});

test("découpe une image cadrée avec ses calques et maintient les identifiants entre deux aperçus", () => {
  const frame = {
    ...fillFrame(newPanel(page, bounds), new Blob(["image"])), id: "sky",
    imagePlacement: { x: -40, y: 0, width: 900, height: 500 },
  };
  const existing = newEffect(page, effects[0], frame);
  const layers = insertInPanel([frame], "sky", [existing], "case");
  const source = { ...comic, pages: [{ ...page, layers }] };
  const value = plan(cut, { ...boom, panelId: "sea" }, update("sea", { shape: "diamond" }));
  const result = compose(source, scope, value, new Map());
  const again = compose(source, scope, value, new Map(), false, result);
  expect(again.comic).toEqual(result.comic);
  expect(result.pages[0].layers[0].name).toBe("Découpe 1");
  const [left, right] = result.pages[0].layers[0].layers;
  expect(left.layers[0]).toMatchObject({ id: "sky", imagePlacement: { x: -40 } });
  expect(right.layers[0]).toMatchObject({ id: result.layerIds.get("sea"), polygon: shapes[4].points });
  expect(left.layers[0].width).toBeCloseTo(390);
  expect(right.layers[0].width).toBeCloseTo(390);
  expect(right.layers[0].imagePlacement.x).toBeCloseTo(-450);
  expect(right.layers[2].text).toBe("KRAK");
  const all = flattenLayers([left, right]);
  expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
});

test("une forme libre peut être découpée puis le calque passé à droite reste modifiable", () => {
  const polygon = [{ x: 0, y: 0 }, { x: 1, y: 0.1 }, { x: 1, y: 1 }, { x: 0.1, y: 1 }];
  const value = plan(
    { ...layout, frames: [{ id: "sky", bounds, polygon }] },
    { ...boom, bounds: { x: 640, y: 270, width: 180, height: 110 } },
    cut,
    update("boom", { text: "ZAP", sound: { slant: 30 } }),
    update("sea", { polygon }),
  );
  const result = compose(comic, scope, value, new Map());
  const [left, right] = result.pages[0].layers[0].layers;
  expect(left.layers).toHaveLength(1);
  expect(right.layers[0].polygon).toEqual(polygon);
  expect(right.layers[1]).toMatchObject({ id: result.layerIds.get("boom"), text: "ZAP", sound: { slant: 30 } });
});

test("la validation partielle suit les cadres, la coupe et les déplacements dans la pile", () => {
  const value = plan(layout, cut, { ...boom, panelId: "sea" }, lightning, { tool: "addText", id: "t", text: "Titre", bounds },
    { tool: "placeInPanel", id: "t", panelId: "sky" }, { tool: "moveLayer", id: "t", targetId: "rays", side: "below" });
  expect(reviewPlan(value, page, [frameKey("sky")]).count).toBe(1);
  expect(reviewPlan(value, page, ["5"]).excluded).toEqual(["5", "6"]);
  const selected = reviewPlan(value, page, ["3"]).plan;
  const result = compose(comic, scope, revisePlan(selected, [{ index: 2, value: "BAM" }]), new Map());
  expect(flattenLayers(result.pages[0].layers).map(item => item.text)).toContain("BAM");
});

test("les commandes invalides et les contournements de verrous sont refusés avant la génération", () => {
  const context = readProject(comic, page, new Set());
  const check = (...steps) => validatePlan(plan(layout, lightning, ...steps), context);
  for (const command of [
    update("sky", { polygon: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 1, y: 0 }] }),
    update("rays", { sound: { bend: 20 } }), update("rays", { effect: { weight: 101 } }),
    update("sky", { effect: { pattern: "rain" } }), update("rays", { locked: false }),
    { ...boom, sound: { slant: 50 } }, { ...boom, panelId: "rays" }, { ...cut, from: cut.to },
    { tool: "moveLayer", id: "rays", targetId: "sky", side: "above" },
  ]) expect(() => check(command)).toThrow();
  expect(() => check(boom, { tool: "moveLayer", id: "rays", targetId: "boom", side: "above" })).toThrow();
  expect(() => check(update("rays", { locked: true }), cut)).toThrow("verrous");
  expect(() => check(update("rays", { locked: true }), update("sky", { x: 0 }))).toThrow("verrous");
});
