import { planningLabels, planningTools, type Operation, type PlanningOperation } from "@my-better-t-app/backend/agent/activity";
import type { Charge } from "@my-better-t-app/backend/agent/costs";
import { chatModels, imageModels, providerNames } from "@my-better-t-app/backend/agent/models";
import type { StoryboardPage } from "./storyboard";
import type { RenderReview } from "./composition/render";

export type ActivityStep = {
  location?: { pageId: string; layerIds: string[] };
  reference?: PlanningOperation["reference"];
  repair?: PlanningOperation["repair"];
  correctedCommands?: number[];
  label: string;
  tool?: Operation["tool"];
  toolCall?: boolean;
  creativeNote?: string;
  continueFrom?: number;
  cardIndex?: number;
  board?: PlanningOperation["board"];
  status: Operation["status"];
  startedAt?: number;
  durationMs?: number;
  cost?: Charge;
  target?: string;
  detail?: string;
  image?: number;
  model?: string;
};

export function traceModel(id: string) {
  const model = chatModels[id as keyof typeof chatModels] ?? imageModels[id as keyof typeof imageModels];
  return model ? model.label + " · " + providerNames[model.provider] : id;
}

export function illustrationTargets(sheets: StoryboardPage[]) {
  const targets = new Map<number, string>();
  for (const page of sheets) {
    for (const section of page.sections) {
      for (const step of section.steps) {
        if (!step.illustration) continue;
        const label = [page.name, section.number && `Case ${section.number}`, step.command.tool === "editImage" && "Retouche"];
        targets.set(step.illustration, label.filter(Boolean).join(" · "));
      }
    }
  }
  return targets;
}

export function renderSteps(preview?: { pages: { id: string; name: string }[]; checks: ReadonlyMap<string, RenderReview> }): ActivityStep[] {
  if (!preview) return [];
  return preview.pages.flatMap(({ id, name }): ActivityStep[] => {
    const report = preview.checks.get(id);
    if (!report) return [];
    return [{
      label: "Contrôle du rendu", target: name,
      location: { pageId: id, layerIds: report.layerIds ?? [] },
      status: report.warnings.length ? "review" : report.adjusted.length ? "corrected" : "done",
      detail: [
        report.checked && `${report.checked} élément${report.checked > 1 ? "s vérifiés" : " vérifié"}`,
        report.adjusted.length && "Ajusté · " + report.adjusted.join(", "),
        ...report.warnings,
      ].filter(Boolean).join(" · "),
    }];
  });
}

function legacyStep(text: string): ActivityStep {
  const label = text.replace(/ · à revoir$/, "");
  return {
    tool: planningTools.find((tool) => planningLabels[tool] === label),
    label,
    status: label === text ? "done" : "review",
  };
}

export function activitySteps(
  operations: Operation[] = [], activity: string[] = [], imageCosts: Charge[] = [],
  locations?: (ActivityStep["location"] | null)[],
): ActivityStep[] {
  // The current illustration has its own card next to the storyboard.
  const steps = operations.flatMap((op, index): ActivityStep[] => {
    if (op.tool === "illustration" && op.status === "running") return [];
    // Historical staged plans kept their original alert after a successful repair.
    const next = operations[index + 1];
    const repaired = op.status === "review" && (op.tool === "planArtwork" || op.tool === "planLettering") &&
      next?.tool === "repairPlan" && next.status === "done";
    return [{
      ...op,
      location: locations?.[index] ?? undefined,
      status: repaired ? "corrected" : op.status,
      label: op.tool === "illustration" ? `Illustration ${op.image}`
        : op.repair === "local" ? "Correction automatique locale"
        : op.repair === "model" ? "Correction par l’agent" : planningLabels[op.tool],
      cost: op.cost ?? (op.tool === "illustration" && !op.model ? imageCosts[op.image - 1] : undefined),
    }];
  });
  // A proposal from before structured tracking can still be approved and illustrated today.
  if (steps.some(op => op.tool !== "illustration" && op.tool !== "directComposition" && op.tool !== "compareComposition"))
    return steps;
  const legacy = activity.map(legacyStep).filter(item => !steps.some(step => step.tool === item.tool));
  return [...legacy, ...steps];
}
