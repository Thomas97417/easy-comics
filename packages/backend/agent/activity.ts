import { v, type Infer } from "convex/values";
import { charge, type Charge } from "./costs";

const toolLabels = {
  readChapter: "Lecture du chapitre",
  readPage: "Lecture d’une page",
  readStoryPlan: "Consultation du scénario",
  readStoryGraph: "Lecture de la trame",
  readStoryNodes: "Lecture des cartes",
  readReferences: "Lecture des références",
  proposeStoryChanges: "Préparation des changements de trame",
  searchSeries: "Recherche dans mes séries",
  proposeSeries: "Préparation du rattachement",
  proposeReferences: "Préparation des fiches",
  readCharacters: "Consultation des personnages",
  inspectPage: "Lecture de la planche",
  inspectLayer: "Lecture du calque",
  getStudioPresets: "Consultation des modèles de l’atelier",
  inspectSelection: "Vérification de la sélection",
  getPagePreview: "Examen de la planche",
  measureText: "Estimation de la place du texte",
  validateLayout: "Vérification des chevauchements",
  proposeChanges: "Vérification de la proposition",
};

export const studioToolNames = Object.keys(toolLabels) as (keyof typeof toolLabels)[];
export function isStoryProposal(tool: string) {
  return tool === "proposeStoryChanges" || tool === "proposeReferences" || tool === "proposeSeries";
}
export const planningLabels = {
  planStory: "Choix narratif",
  directComposition: "Analyse des illustrations et de la composition",
  compareComposition: "Comparaison avant et après",
  planBatch: "Composition de la planche",
  planArtwork: "Découpage et illustrations",
  planLettering: "Effets et lettrage",
  reviewGraphics: "Relecture des effets et des sons",
  repairPlan: "Correction de la proposition",
  ...toolLabels,
};

export const planningTools = Object.keys(planningLabels) as (keyof typeof planningLabels)[];

const timing = {
  startedAt: v.number(),
  durationMs: v.optional(v.number()),
  status: v.union(v.literal("running"), v.literal("done"), v.literal("review"), v.literal("corrected"), v.literal("interrupted")),
  target: v.optional(v.string()),
  detail: v.optional(v.string()),
  cost: v.optional(charge),
};
export const planningOperation = v.object({
  ...timing, tool: v.union(...planningTools.map((tool) => v.literal(tool))),
  // Some operations (notably proposeChanges) also run locally, outside the SDK.
  toolCall: v.optional(v.literal(true)),
  creativeNote: v.optional(v.string()),
  continueFrom: v.optional(v.number()),
  cardIndex: v.optional(v.number()),
  board: v.optional(v.object({ scope: v.union(v.literal("series"), v.literal("chapter")), node: v.optional(v.string()) })),
  model: v.optional(v.string()),
  invalidPlan: v.optional(v.literal(true)),
  repair: v.optional(v.union(v.literal("local"), v.literal("model"))),
  correctedCommands: v.optional(v.array(v.number())),
  focus: v.optional(v.object({ page: v.number(), layers: v.array(v.number()) })),
  reference: v.optional(v.id("agentFiles")),
});
export const operation = v.union(
  planningOperation,
  v.object({ ...timing, tool: v.literal("illustration"), image: v.number(), model: v.optional(v.string()) }),
);
export type PlanningOperation = Infer<typeof planningOperation>;
export type Operation = Infer<typeof operation>;

// Approval replaces the draft with the retained commands. Keep the original
// diagnosis and link only the corrections that survived the author's choices.
export function retainedOperations(operations: Operation[] | undefined, indexes: number[]) {
  const positions = new Map(indexes.map((original, position) => [original, position]));
  return operations?.map(op => op.tool !== "illustration" && op.correctedCommands
    ? { ...op, correctedCommands: op.correctedCommands.flatMap(i => positions.get(i) ?? []) }
    : op);
}

export const storyArea = v.union(v.literal("series"), v.literal("chapter"), v.literal("references"), v.literal("collection"));

// Read-only text for the current conversation. No edit, IDs or before/after
// data that could be mistaken for an actionable proposal.
const writingPreview = v.object({
  scope: storyArea,
  items: v.array(v.object({ label: v.string(), title: v.string(), text: v.string() })),
  earlier: v.number(),
  prepared: v.boolean(),
});
export type WritingPreview = Infer<typeof writingPreview>;

export const planningUsage = v.object({
  startedAt: v.number(), durationMs: v.optional(v.number()), calls: v.number(), tokens: v.number(),
  cost: v.optional(charge), detail: v.optional(v.string()),
  preparingTool: v.optional(v.union(...studioToolNames.map(tool => v.literal(tool)))),
  liveNote: v.optional(v.string()),
  writing: v.optional(v.array(writingPreview)),
  // Only public counts for the current model call. Never a resumable plan.
  draft: v.optional(v.object({
    kind: v.union(v.literal("layout"), v.literal("artwork"), v.literal("lettering"), v.literal("graphics"), v.literal("edit")),
    detail: v.string(),
  })),
});
export type PlanningUsage = Infer<typeof planningUsage>;

export function closeOperations(operations: Operation[] | undefined, status: "done" | "interrupted", cost?: Charge) {
  return operations?.map((item): Operation => item.status === "running"
    ? { ...item, status, durationMs: Math.max(0, Date.now() - item.startedAt), ...(cost && { cost }) }
    : item);
}

export function clearDraft(usage: PlanningUsage | undefined) {
  if (!usage) return;
  const writing = usage.writing?.filter(group => group.prepared);
  return { ...usage, draft: undefined, preparingTool: undefined, liveNote: undefined,
    writing: writing?.length ? writing : undefined };
}

export function closePlanning(usage: PlanningUsage | undefined, detail?: string) {
  if (!usage || usage.durationMs !== undefined) return usage;
  return { ...usage, durationMs: Math.max(0, Date.now() - usage.startedAt), detail,
    preparingTool: undefined, liveNote: undefined, writing: undefined, draft: detail ? undefined : usage.draft };
}

// Keep the text-only history readable by clients already open during rollout.
export function activityLabels(operations: Operation[]) {
  return operations.flatMap(({ tool, status }) => {
    if (tool === "illustration" || status === "running" || status === "interrupted") return [];
    return [planningLabels[tool] + (status === "review" ? " · à revoir" : "")];
  });
}
