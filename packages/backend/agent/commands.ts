import { maxSeriesNotes } from "../series-tags";
import { planContextSchema } from "../story-plan";
import { maxWebtoonGap, maxSequenceHeight, webtoonWidth } from "../comic-file";
import { maximumPageMargin, maximumCoverOffset } from "../page-settings";
import { z } from "zod";
import { bubbleOptions, bubbleSnapshot, font, preset } from "./bubbles";
import { continuity } from "./continuity";
import { color, effect, graphicOptions, outline, point, sound, soundPreset, textStroke, verticalAlign } from "./graphics";

export { defaultOptions, optionsSchema, type AgentOptions } from "./models";

export const maxAgentAttachments = 4;

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const sequenceGap = z.number().int().min(0).max(maxWebtoonGap).optional();
const size = z.number().int().min(200).max(4000);
// Gemini tool declarations accept minimum, but not draft-7 exclusiveMinimum.
const dimension = z.number().min(0).max(8000).refine((value) => value > 0);
const coordinate = z.number().min(-8000).max(8000);
const name = z.string().trim().min(1).max(100);
const divider = z.number().int().min(1).max(15);
const cutLine = z.strictObject({
  from: point.optional(), to: point.optional(), through: point.optional(),
  parallelTo: divider.optional(), perpendicularTo: divider.optional(),
  fromStop: divider.optional(), toStop: divider.optional(),
}).refine(line => line.through
  ? !line.from && !line.to && (!!line.parallelTo !== !!line.perpendicularTo)
  : !!line.from && !!line.to && !line.parallelTo && !line.perpendicularTo);
const divisions = z.number().int().min(2).max(16).optional();
const cutPanel = z.strictObject({
  tool: z.literal("cutPanel"), pageId: id, id, gap: z.number().min(0).max(120),
  from: point.optional(), to: point.optional(), secondId: id.optional(),
  columns: divisions, rows: divisions, cuts: z.array(cutLine).min(1).max(15).optional(),
  newIds: z.array(id).min(1).max(15).optional(),
  groupAfterCut: z.boolean().optional(), groupId: id.optional(), fixed: z.boolean().optional(),
}).refine(c => !(c.groupAfterCut === false && c.groupId) && (c.newIds
  ? !c.secondId && !c.from && !c.to && !!(c.cuts || c.columns || c.rows)
  : !!c.from && !!c.to && !!c.secondId && !c.cuts && !c.columns && !c.rows));
const pageFields = {
  name, width: size, height: z.number().int().min(1).max(maxSequenceHeight),
  background: color.optional(), margin: z.number().int().min(0).max(1999).optional(),
  gapAfter: sequenceGap, coverOffset: z.number().int().min(0).max(maxSequenceHeight).optional(),
};
const pageSettings = z.strictObject({ ...pageFields, cover: z.boolean().optional() });
export const bounds = z.strictObject({ x: coordinate, y: coordinate, width: dimension, height: dimension });
const text = z.string().trim().min(1).max(1200);
const lettering = {
  fontSize: z.number().min(6).max(640).optional(),
  textStroke: textStroke.partial().optional(),
  verticalAlign: verticalAlign.optional(),
  font: font.optional(),
  color: color.optional(),
  align: z.enum(["left", "center", "right"]).optional(),
};
const patch = z.strictObject({
  ...bounds.partial().shape,
  ...lettering,
  name: name.optional(),
  text: text.optional(),
  preset: preset.optional(),
  ...bubbleOptions,
  fill: z.union([color, z.literal("transparent")]).optional(),
  border: z.number().min(0).max(100).optional(),
  borderColor: color.optional(),
  ...graphicOptions,
  ...outline,
  effect: effect.partial().optional(),
  sound: sound.partial().optional(),
  soundPreset: soundPreset.optional(),
  hidden: z.boolean().optional(),
  locked: z.boolean().optional(),
  flipX: z.boolean().optional(),
  flipY: z.boolean().optional(),
  fit: z.enum(["cover", "contain"]).optional(),
  imagePlacement: bounds.optional(),
  radius: z.number().min(0).max(4000).optional(),
});
const element = { pageId: id, id, panelId: id.optional() };
const label = { ...element, text, bounds, ...lettering };
const graphic = { ...element, ...graphicOptions, bounds: bounds.optional() };
const picture = {
  pageId: id, id, prompt: z.string().trim().min(1).max(3000),
  // Reading copy for the storyboard. Older plans only have the generation prompt.
  scene: z.string().trim().max(360).optional(),
};
const command = z.discriminatedUnion("tool", [
  pageSettings.extend({ tool: z.literal("createPage"), pageId: id }),
  z.strictObject({ tool: z.literal("updatePage"), pageId: id, patch: pageSettings.partial() }),
  z.strictObject({
    tool: z.literal("createLayout"),
    pageId: id,
    layout: z.enum(["strips", "grid", "split", "custom"]),
    frames: z
      .array(z.strictObject({ id, bounds: bounds.optional(), ...outline }))
      .min(1)
      .max(16),
  }),
  z.strictObject({
    tool: z.literal("generateImage"), ...picture, panelId: id.optional(), bounds: bounds.optional(),
    continuity: continuity.optional(),
  }),
  z.strictObject({ tool: z.literal("editImage"), ...picture }),
  z.strictObject({ tool: z.literal("addBubble"), ...label, preset, ...bubbleOptions }),
  z.strictObject({ tool: z.literal("addText"), ...label }),
  z.strictObject({
    tool: z.literal("addSound"), ...graphic,
    text: text.max(120).describe("Bruitage libre à écrire pour cette scène, indépendant du style visuel."),
    preset: soundPreset.optional(), ...lettering, sound: sound.partial().optional(),
  }),
  z.strictObject({
    tool: z.literal("addEffect"), ...graphic, effect: effect.partial().required({ pattern: true }),
  }),
  cutPanel,
  z.strictObject({
    tool: z.literal("placeInPanel"), pageId: id, id, panelId: id, overflow: z.boolean().optional(),
  }),
  z.strictObject({ tool: z.literal("removeFromPanel"), pageId: id, id }),
  z.strictObject({ tool: z.literal("moveLayer"), pageId: id, id, targetId: id, side: z.enum(["above", "below"]) }),
  z.strictObject({ tool: z.literal("updateLayer"), pageId: id, id, patch }),
  z.strictObject({ tool: z.literal("groupLayers"), pageId: id, id, name, ids: z.array(id).min(2).max(64) }),
  z.strictObject({
    tool: z.literal("transformGroup"), pageId: id, id,
    dx: coordinate.optional(), dy: coordinate.optional(), scale: z.number().min(0).max(100).optional(),
    rotation: z.number().min(-360).max(360).optional(),
  }).refine(c => (c.scale ?? 1) > 0 && !!(c.dx || c.dy || c.rotation || (c.scale ?? 1) !== 1)),
  z.strictObject({ tool: z.literal("ungroupLayers"), pageId: id, id }),
]);
export const planSchema = z.strictObject({
  message: z.string().trim().min(1).max(4000),
  commands: z.array(command).max(128),
});
export type AgentPlan = z.infer<typeof planSchema>;
export type AgentCommand = AgentPlan["commands"][number];
export type ImageCommand = Extract<AgentCommand, { prompt: string }>;
export function isImageCommand(c: AgentCommand): c is ImageCommand {
  return c.tool === "generateImage" || c.tool === "editImage";
}

// The active page is the only existing page an edit can address. No binary data in prompts.
export const contextSchema = z.strictObject({
  title: z.string().max(200),
  active: id,
  // Absence means an older client may only have shared pages up to active.
  memoryScope: z.literal("chapter").optional(),
  chapterNumber: z.number().int().positive().optional(),
  webtoon: z.literal(true).optional(),
  coverPageId: id.optional(),
  seriesNotes: z.string().max(maxSeriesNotes).optional(),
  storyPlan: planContextSchema.optional(),
  previousEpisodes: z.array(z.strictObject({
    chapter: z.number().int().positive().optional(),
    title: z.string().max(120), description: z.string().max(600),
  })).max(5).optional(),
  pages: z
    .array(z.strictObject({ ...pageFields, id, name: z.string().max(200), background: z.string().max(40).optional() }))
    .min(1)
    .max(100),
  selection: z.array(id).max(200),
  layers: z
    .array(
      z.strictObject({
        id,
        kind: z.enum(["text", "bubble", "image", "panel", "group", "effect"]),
        name: z.string().max(200),
        locked: z.boolean(),
        parent: id.optional(),
        frameId: id.optional(),
        overflow: z.boolean().optional(),
        polygon: z.array(point).max(128).optional(),
        imagePlacement: z.strictObject({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).optional(),
        effect: effect.optional(),
        sound: sound.optional(),
        textStroke: textStroke.extend({ width: z.number() }).optional(),
        verticalAlign: verticalAlign.optional(),
        text: z.string().max(1200).optional(),
        bounds: bounds.optional(),
        hidden: z.boolean().optional(),
        rotation: z.number().optional(),
        flipX: z.boolean().optional(),
        flipY: z.boolean().optional(),
        fontSize: z.number().optional(),
        font: lettering.font,
        align: lettering.align,
        color: z.string().max(40).optional(),
        fill: z.string().max(40).optional(),
        opacity: z.number().optional(),
        border: z.number().optional(),
        borderColor: z.string().max(40).optional(),
        fit: z.enum(["contain", "cover"]).optional(),
        radius: z.number().optional(),
        ...bubbleSnapshot,
      }),
    )
    .max(600),
}).refine(({ pages, webtoon, coverPageId }) =>
  (!coverPageId || (webtoon && pages.some(p => p.id === coverPageId))) &&
  pages.every(page => (page.margin ?? 0) <= maximumPageMargin(page) && (webtoon
    ? page.width === webtoonWidth && (page.coverOffset ?? 0) <= maximumCoverOffset(page)
    : page.height >= 200 && page.gapAfter === undefined && page.coverOffset === undefined)));
export type AgentContext = z.infer<typeof contextSchema>;

export const toolLabels = {
  createPage: "Planche",
  updatePage: "Réglages de page",
  createLayout: "Mise en page",
  generateImage: "Illustration",
  editImage: "Retouche",
  addText: "Texte",
  addEffect: "Effet graphique",
  addSound: "Onomatopée",
  cutPanel: "Découpe de la case",
  placeInPanel: "Masque d’écrêtage",
  removeFromPanel: "Sortie de la case",
  moveLayer: "Ordre des calques",
  addBubble: "Bulle",
  updateLayer: "Modification",
  groupLayers: "Groupe",
  transformGroup: "Transformation du groupe",
  ungroupLayers: "Dissociation du groupe",
} as const;
