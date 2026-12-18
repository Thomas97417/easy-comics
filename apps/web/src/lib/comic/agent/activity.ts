import { planningLabels, planningTools, type Operation } from "@my-better-t-app/backend/agent/activity";
import type { Charge } from "@my-better-t-app/backend/agent/costs";

export type ActivityStep = {
  label: string;
  tool?: Operation["tool"];
  status: Operation["status"];
  startedAt?: number;
  durationMs?: number;
  cost?: Charge;
};

function legacyStep(text: string): ActivityStep {
  const label = text.replace(/ · à revoir$/, "");
  return {
    tool: planningTools.find((tool) => planningLabels[tool] === label),
    label,
    status: label === text ? "done" : "review",
  };
}

export function activitySteps(operations: Operation[] = [], activity: string[] = [], imageCosts: Charge[] = []): ActivityStep[] {
  // The current illustration has its own progress bar next to the storyboard.
  const steps = operations
    .filter((op) => op.tool !== "illustration" || op.status !== "running")
    .map((op) => ({
      ...op,
      label: op.tool === "illustration" ? `Illustration ${op.image}` : planningLabels[op.tool],
      cost: op.tool === "illustration" ? imageCosts[op.image - 1] : undefined,
    }));
  // A proposal from before structured tracking can still be approved and illustrated today.
  if (steps.some((op) => op.tool !== "illustration")) return steps;
  return [...activity.map(legacyStep), ...steps];
}
