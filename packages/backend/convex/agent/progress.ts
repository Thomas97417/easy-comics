"use node";
import { parsePartialJSON, type ChatMiddleware } from "@tanstack/ai";
import { planningTools, type PlanningOperation } from "../../agent/activity";
import { maxPlanningCalls, providerForModel } from "../../agent/models";
import type { Doc } from "../_generated/dataModel";
import { ProviderError } from "./generation";

const maxTools = 8;

function needsReview(result: unknown) {
  if (!result || typeof result !== "object") return false;
  return "error" in result || ("valid" in result && result.valid === false) ||
    ("fits" in result && result.fits === false) ||
    ("outside" in result && Array.isArray(result.outside) && result.outside.length > 0) ||
    ("overlaps" in result && Array.isArray(result.overlaps) && result.overlaps.length > 0);
}

type Progress = {
  partial: string;
  operations: PlanningOperation[];
  calls: number;
  tokens: number;
  spent: number;
  costKnown: boolean;
  usageCost?: number;
};
export type Publish = (progress: Progress) => Promise<boolean>;

export function trackPlanning(turn: Doc<"agentTurns">, publish: Publish, phases?: PlanningOperation[]): ChatMiddleware {
  const operations: PlanningOperation[] = phases ?? [];
  // Provider IDs only correlate callbacks in this worker. Never publish them or tool inputs/results.
  const pending = new Map<string, number>();
  let published = Promise.resolve();
  let calls = 0;
  let priced = 0;
  let tokens = turn.tokens ?? 0;
  let spent = turn.spent;
  let toolCount = 0;
  let partial = "";
  let nextUpdate = 0;
  let updates = 0;

  const included = providerForModel(turn.settings.chatModel) === "trame";
  function send(usageCost?: number) {
    const update = {
      operations: [...operations], partial, calls: (turn.calls ?? 0) + calls,
      spent: included ? turn.spent : spent, tokens, costKnown: turn.costKnown && (included || priced === calls),
      usageCost: included ? usageCost : undefined,
    };
    // Parallel tools may finish together. Commit snapshots in order so a slower write cannot undo a result.
    published = published.then(async () => {
      if (!await publish(update)) throw new ProviderError("Demande interrompue.");
    });
    return published;
  }

  return {
    name: "atelier",
    async onConfig(ctx) {
      if (ctx.phase !== "beforeModel") return;
      if (++calls > maxPlanningCalls) throw new ProviderError("Limite de conversation atteinte.");
      partial = "";
      // Recheck the ticket before each paid call, including after local tools.
      await send();
      if (!phases && (calls === maxPlanningCalls || toolCount >= maxTools)) return { toolChoice: "none" };
    },
    async onBeforeToolCall(_, { toolName, toolCallId }) {
      if (++toolCount > maxTools) return { type: "skip", result: { error: "Limite atteinte, fournis le plan final." } };
      const tool = planningTools.find((name) => name === toolName);
      if (!tool) return;
      pending.set(toolCallId, operations.length);
      operations.push({ tool, startedAt: Date.now(), status: "running" });
      await send();
    },
    async onAfterToolCall(_, { toolCallId, ok, result, duration }) {
      const index = pending.get(toolCallId);
      if (index === undefined) return;
      pending.delete(toolCallId);
      const status = !ok || needsReview(result) ? "review" : "done";
      operations[index] = { ...operations[index], status, durationMs: duration };
      await send();
    },
    async onChunk(ctx, chunk) {
      // Only display the assistant's public message. Commands, arguments and
      // reasoning never reach the panel before validation.
      if (phases || chunk.type !== "TEXT_MESSAGE_CONTENT" || Date.now() < nextUpdate || updates >= 30) return;
      const draft = parsePartialJSON(ctx.accumulatedContent);
      if (typeof draft?.message !== "string") return;
      nextUpdate = Date.now() + 450;
      if (partial === draft.message) return;
      partial = draft.message.slice(0, 4000);
      updates++;
      await send();
    },
    async onUsage(_, usage) {
      if (typeof usage.cost === "number" && Number.isFinite(usage.cost)) {
        spent += usage.cost;
        priced++;
      }
      tokens += usage.totalTokens ?? 0;
      await send(usage.cost);
    },
  };
}
