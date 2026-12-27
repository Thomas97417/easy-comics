import { z } from "zod";
import type { Doc } from "../convex/_generated/dataModel";
import { isImageCommand, planSchema, type AgentContext, type AgentPlan } from "./commands";
import { comparison, critique, refine } from "./direction";

const decision = {
  nextStep: z.enum(["continue", "finish"]).optional(),
  reviewed: z.array(z.number().int().min(1)).max(128).optional(),
};
export const inspectStep = critique.extend(decision);
export const compareStep = comparison.partial({ preferAfter: true }).extend(decision);

type Checkpoint = NonNullable<Doc<"agentTurns">["directorCheckpoint"]>;
export class DirectorProgressError extends Error {}

// Stable command numbers work for images, frames and lettering, including
// commands without an id. Neither the order nor the approved text can change.
export function directorTargets(plan: AgentPlan) {
  return plan.commands.map((command, i) => ({
    number: i + 1, pageId: command.pageId, tool: command.tool,
    id: "id" in command ? command.id : undefined,
  }));
}

function validateTargets(plan: AgentPlan, reviewed: number[]) {
  if (reviewed.some(n => n > plan.commands.length)) throw new DirectorProgressError("Élément à vérifier introuvable.");
}

function advance(previous: Checkpoint | undefined, reviewed: number[], message: string) {
  const checks = previous?.checks ?? [];
  const visited = new Set(checks.flatMap(check => check.targets));
  const targets = [...new Set(reviewed)].filter(n => !visited.has(n));
  if (!targets.length) throw new DirectorProgressError(
    "Le Directeur n’a vérifié aucun nouvel élément. Analyse interrompue pour éviter une boucle.",
  );
  return [...checks, { targets, message }];
}

export function inspectComposition(original: AgentPlan, context: AgentContext, previous: Checkpoint | undefined, response: unknown) {
  const { nextStep, reviewed = [], ...reply } = inspectStep.parse(response);
  validateTargets(original, reviewed);
  const base = previous?.plan ? planSchema.parse(JSON.parse(previous.plan)) : original;
  const result = refine(base, context, reply);
  const issues = [...(previous?.issues ?? [])];
  const targets = [...reviewed];
  let image = 0;
  for (const [i, command] of base.commands.entries()) {
    if (result.plan && JSON.stringify(result.plan.commands[i]) !== JSON.stringify(command)) targets.push(i + 1);
    if (!isImageCommand(command)) continue;
    image++;
    const issue = result.issues.find(item => item.image === image);
    if (issue && !issues.some(item => item.image === image)) {
      issues.push(issue);
      targets.push(i + 1);
    }
  }
  // A later pass may undo a previous edit. Drop the draft immediately so a
  // final summary cannot trigger a paid comparison of two identical versions.
  const candidate = result.plan ?? base;
  const plan = candidate !== original && JSON.stringify(candidate.commands) !== JSON.stringify(original.commands)
    ? JSON.stringify(candidate) : undefined;
  if (nextStep === "continue") {
    const checks = advance(previous, targets, result.message);
    return { checkpoint: { checks, plan, issues } };
  }
  return { message: result.message, plan, issues };
}

export function compareCompositions(plan: AgentPlan, previous: Checkpoint | undefined, response: unknown, warnings: boolean) {
  const { nextStep, reviewed = [], message, preferAfter } = compareStep.parse(response);
  validateTargets(plan, reviewed);
  if (nextStep === "continue") {
    const checks = advance(previous, reviewed, message);
    return { checkpoint: { checks } };
  }
  return { message, preferAfter: comparison.shape.preferAfter.parse(preferAfter) && !warnings };
}
