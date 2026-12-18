import { v, type Infer } from "convex/values";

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
  status: v.union(v.literal("running"), v.literal("done"), v.literal("review"), v.literal("interrupted")),
};
export const planningOperation = v.object({
  ...timing, tool: v.union(...planningTools.map((tool) => v.literal(tool))),
});
export const operation = v.union(
  planningOperation,
  v.object({ ...timing, tool: v.literal("illustration"), image: v.number() }),
);
export type PlanningOperation = Infer<typeof planningOperation>;
export type Operation = Infer<typeof operation>;

export function closeOperations(operations: Operation[] | undefined, status: "done" | "interrupted") {
  return operations?.map((item): Operation => item.status === "running"
    ? { ...item, status, durationMs: Math.max(0, Date.now() - item.startedAt) }
    : item);
}

// Keep the text-only history readable by clients already open during rollout.
export function activityLabels(operations: Operation[]) {
  return operations.flatMap(({ tool, status }) => {
    if (tool === "illustration" || status === "running" || status === "interrupted") return [];
    return [planningLabels[tool] + (status === "review" ? " · à revoir" : "")];
  });
}
