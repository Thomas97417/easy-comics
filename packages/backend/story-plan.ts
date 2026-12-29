import { z } from "zod";
import { cardBodySchema } from "./story-content";

export const threadColors = ["coral", "mint", "iris", "gold", "sky", "rose"] as const;
export const colorNames = { coral: "Corail", mint: "Menthe", iris: "Violet", gold: "Or", sky: "Bleu", rose: "Rose" };
export const beatTypes = ["Idée", "Scène", "Indice", "Question", "Tournant", "Révélation", "Résolution"] as const;
export const relations = ["Puis", "Provoque", "Prépare", "Résout", "En parallèle"] as const;
export const maxBeats = 200;
export const maxLinks = 500;
export const maxThreads = 24;
export const cardLimits = { width: { min: 160, max: 1200 }, height: { min: 110, max: 1200 } };
const id = z.string().min(1).max(100);

export const plotSchema = z.strictObject({
  summary: z.string().max(60000),
  threads: z.array(z.strictObject({
    id, name: z.string().max(80), color: z.enum(threadColors),
  })).min(1).max(maxThreads),
  beats: z.array(z.strictObject({
    id, thread: id, type: z.enum(beatTypes), title: z.string().max(140),
    body: cardBodySchema, character: z.string().max(120),
    x: z.number().min(-1e9).max(1e9), y: z.number().min(-1e9).max(1e9),
    width: z.number().int().min(cardLimits.width.min).max(cardLimits.width.max).optional(),
    height: z.number().int().min(cardLimits.height.min).max(cardLimits.height.max).optional(),
    pageId: z.string().max(200).optional(), chapter: z.number().int().min(1).max(9999).optional(),
    seriesBeatId: id.optional(),
  })).max(maxBeats),
  links: z.array(z.strictObject({ from: id, to: id, relation: z.enum(relations) })).max(maxLinks),
}).refine(plan => {
  const beats = new Set(plan.beats.map(beat => beat.id));
  const threads = new Set(plan.threads.map(thread => thread.id));
  const pairs = new Set(plan.links.map(link => JSON.stringify([link.from, link.to])));
  return beats.size === plan.beats.length && threads.size === plan.threads.length && pairs.size === plan.links.length &&
    plan.beats.every(beat => threads.has(beat.thread)) &&
    plan.links.every(link => link.from !== link.to && beats.has(link.from) && beats.has(link.to));
});

export type StoryPlan = z.infer<typeof plotSchema>;
export const emptyPlan: StoryPlan = {
  threads: [{ id: "main", name: "Fil principal", color: "coral" }],
  beats: [], links: [], summary: "",
};
export type Beat = StoryPlan["beats"][number];
export type StoryLink = StoryPlan["links"][number];
export type StoryThread = StoryPlan["threads"][number];

export const planContextSchema = z.strictObject({
  series: z.string().max(3600).optional(),
  chapter: z.string().max(5200).optional(),
  pages: z.string().max(4600).optional(),
});

export type PlanContext = z.infer<typeof planContextSchema>;
