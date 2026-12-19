import { v, type Infer } from "convex/values";
import { charge, type Charge } from "./costs";

export const planningLabels = {
  directComposition: "Analyse des illustrations et de la composition",
  compareComposition: "Comparaison avant et après",
  planArtwork: "Découpage et illustrations",
  planLettering: "Effets et lettrage",
  repairPlan: "Correction de la proposition",
  inspectPage: "Lecture de la planche",
  inspectLayer: "Lecture du calque",
  getStudioPresets: "Consultation des modèles de l’atelier",
  inspectSelection: "Vérification de la sélection",
  getPagePreview: "Examen de la planche",
  measureText: "Estimation de la place du texte",
  validateLayout: "Vérification des chevauchements",
  proposeChanges: "Vérification de la proposition",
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
  invalidPlan: v.optional(v.literal(true)),
});
export const operation = v.union(
  planningOperation,
  v.object({ ...timing, tool: v.literal("illustration"), image: v.number(), model: v.optional(v.string()) }),
);
export type PlanningOperation = Infer<typeof planningOperation>;
export type Operation = Infer<typeof operation>;

export const planningUsage = v.object({
  startedAt: v.number(), durationMs: v.optional(v.number()), calls: v.number(), tokens: v.number(),
  cost: v.optional(charge), detail: v.optional(v.string()),
});
export type PlanningUsage = Infer<typeof planningUsage>;

export function closeOperations(operations: Operation[] | undefined, status: "done" | "interrupted", cost?: Charge) {
  return operations?.map((item): Operation => item.status === "running"
    ? { ...item, status, durationMs: Math.max(0, Date.now() - item.startedAt), ...(cost && { cost }) }
    : item);
}

export function closePlanning(usage: PlanningUsage | undefined, detail?: string) {
  if (!usage || usage.durationMs !== undefined) return usage;
  return { ...usage, durationMs: Math.max(0, Date.now() - usage.startedAt), detail };
}

// Keep the text-only history readable by clients already open during rollout.
export function activityLabels(operations: Operation[]) {
  return operations.flatMap(({ tool, status }) => {
    if (tool === "illustration" || status === "running" || status === "interrupted") return [];
    return [planningLabels[tool] + (status === "review" ? " · à revoir" : "")];
  });
}
