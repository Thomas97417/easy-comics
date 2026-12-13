import { z } from "zod";

export const maxAgentAttachments = 4;

export const chatModels = {
  "google/gemini-3.5-flash": "Gemini 3.5 Flash",
  "google/gemini-3.1-flash-lite": "Gemini 3.1 Flash Lite",
} as const;
export const imageModels = {
  "bytedance-seed/seedream-4.5": "Seedream 4.5",
  "google/gemini-nano-banana-2.1": "Nano Banana 2.1",
} as const;

const modelNames = <T extends string>(models: Record<T, string>) => Object.keys(models) as [T, ...T[]];
export const optionsSchema = z.strictObject({
  direct: z.boolean(),
  chatModel: z.enum(modelNames(chatModels)),
  imageModel: z.enum(modelNames(imageModels)),
});
export type AgentOptions = z.infer<typeof optionsSchema>;
export const defaultOptions: AgentOptions = {
  direct: false,
  chatModel: "google/gemini-3.5-flash",
  imageModel: "bytedance-seed/seedream-4.5",
};

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const size = z.number().int().min(200).max(4000);
const dimension = z.number().positive().max(8000);
const coordinate = z.number().min(-8000).max(8000);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const name = z.string().trim().min(1).max(100);
const bounds = z.strictObject({ x: coordinate, y: coordinate, width: dimension, height: dimension });
const preset = z.enum(["dialogue", "thought", "shout", "whisper", "radio", "narration"]);
const percent = z.number().min(0).max(100);
const bubbleTail = z.strictObject({
  tailShape: z.enum(["pointed", "curved", "lightning", "dots", "none"]),
  tailSide: z.enum(["bottom", "left", "top", "right"]),
  tailPosition: percent,
  tailWidth: percent.min(4),
  tailTip: z.number(),
  tailReach: z.number(),
});
const bubbleTailPatch = bubbleTail.partial().extend({
  target: z.strictObject({ x: percent, y: percent }).optional(),
});
const text = z.string().trim().min(1).max(1200);
const lettering = {
  fontSize: z.number().min(6).max(500).optional(),
  font: z
    .enum([
      "display",
      "body",
      "caption",
      "comic-neue",
      "patrick-hand",
      "kalam",
      "bangers",
      "lilita-one",
      "anton",
      "dm-serif-text",
      "space-mono",
    ])
    .optional(),
  color: color.optional(),
  align: z.enum(["left", "center", "right"]).optional(),
};
const patch = z.strictObject({
  ...bounds.partial().shape,
  ...lettering,
  name: name.optional(),
  text: text.optional(),
  preset: preset.optional(),
  bubbleTail: bubbleTailPatch.optional(),
  fill: z.union([color, z.literal("transparent")]).optional(),
  border: z.number().min(0).max(100).optional(),
  borderColor: color.optional(),
  opacity: z.number().min(0).max(100).optional(),
  rotation: z.number().min(-360).max(360).optional(),
  flipX: z.boolean().optional(),
  flipY: z.boolean().optional(),
  fit: z.enum(["cover", "contain"]).optional(),
  imagePlacement: bounds.optional(),
  radius: z.number().min(0).max(4000).optional(),
});
const label = { pageId: id, id, text, bounds, ...lettering };
const picture = { pageId: id, id, prompt: z.string().trim().min(1).max(3000) };
const command = z.discriminatedUnion("tool", [
  z.strictObject({ tool: z.literal("createPage"), pageId: id, name, width: size, height: size }),
  z.strictObject({
    tool: z.literal("createLayout"),
    pageId: id,
    layout: z.enum(["strips", "grid", "split", "custom"]),
    frames: z
      .array(z.strictObject({ id, bounds: bounds.optional() }))
      .min(1)
      .max(16),
  }),
  z.strictObject({ tool: z.literal("generateImage"), ...picture, bounds: bounds.optional() }),
  z.strictObject({ tool: z.literal("editImage"), ...picture }),
  z.strictObject({ tool: z.literal("addBubble"), ...label, preset }),
  z.strictObject({ tool: z.literal("addText"), ...label }),
  z.strictObject({ tool: z.literal("updateLayer"), pageId: id, id, patch }),
  z.strictObject({ tool: z.literal("groupLayers"), pageId: id, id, name, ids: z.array(id).min(2).max(64) }),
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
  pages: z
    .array(z.strictObject({ id, name: z.string().max(200), width: size, height: size }))
    .min(1)
    .max(100),
  selection: z.array(id).max(200),
  layers: z
    .array(
      z.strictObject({
        id,
        kind: z.enum(["text", "bubble", "image", "panel", "group"]),
        name: z.string().max(200),
        locked: z.boolean(),
        parent: id.optional(),
        text: z.string().max(1200).optional(),
        bounds: bounds.optional(),
        hidden: z.boolean().optional(),
        rotation: z.number().optional(),
        flipX: z.boolean().optional(),
        flipY: z.boolean().optional(),
        fontSize: z.number().optional(),
        bubbleTail: bubbleTail.optional(),
      }),
    )
    .max(600),
});
export type AgentContext = z.infer<typeof contextSchema>;

export const toolLabels = {
  createPage: "Planche",
  createLayout: "Mise en page",
  generateImage: "Illustration",
  editImage: "Retouche",
  addText: "Texte",
  addBubble: "Bulle",
  updateLayer: "Modification",
  groupLayers: "Groupe",
} as const;
