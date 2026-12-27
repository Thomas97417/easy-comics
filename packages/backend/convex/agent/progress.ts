"use node";
import { isDeepStrictEqual } from "node:util";
import { parsePartialJSON, type ChatMiddleware } from "@tanstack/ai";
import { planningTools, type PlanningOperation, type PlanningUsage } from "../../agent/activity";
import { checkScope, layoutFocus, toolDetail, toolFocus, toolTarget } from "../../agent/activity-details";
import type { AgentContext } from "../../agent/commands";
import { attemptCharge } from "../../agent/costs";
import { providerForModel } from "../../agent/models";
import type { Doc } from "../_generated/dataModel";
import { ProviderError, type Reference } from "./generation";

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
  planningUsage: PlanningUsage;
  calls: number;
  tokens: number;
  spent: number;
  costKnown: boolean;
  usageCost?: number;
};
export type Publish = (progress: Progress) => Promise<boolean>;

export function trackPlanning(...args: Parameters<typeof startPlanning>) {
  return startPlanning(...args).middleware;
}

export function startPlanning(
  turn: Doc<"agentTurns">, publish: Publish,
  { context, pages, director, deadline }: {
    context?: AgentContext; pages?: Reference[]; director?: boolean; deadline?: number;
  } = {},
) {
  const operations: PlanningOperation[] = [];
  // Provider IDs only correlate callbacks in this worker. Never publish them or tool inputs/results.
  const pending = new Map<string, number>();
  const checks = new Map<number, { scope: string; call: number }>();
  let published = Promise.resolve();
  let lastCall: Pick<PlanningOperation, "startedAt" | "cost"> = { startedAt: Date.now() };
  let calls = 0;
  let priced = 0;
  const startedAt = Date.now();
  let tokens = 0;
  let spent = 0;
  const consulted: { name: string; args: unknown; call: number }[] = [];
  let toolsClosed = false;
  let partial = "";
  let nextUpdate = 0;
  let updates = 0;

  const included = providerForModel(turn.settings.chatModel) === "trame";
  function send(usageCost?: number) {
    const update: Progress = {
      operations: operations.map(op => ({ ...op })), partial, calls: (turn.calls ?? 0) + calls,
      planningUsage: { startedAt, calls, tokens, cost: included ? "included" : { amount: spent, known: priced === calls } },
      spent: turn.spent + (included ? 0 : spent), tokens: (turn.tokens ?? 0) + tokens,
      costKnown: turn.costKnown && (included || priced === calls),
      usageCost: included ? usageCost : undefined,
    };
    // Parallel tools may finish together. Commit snapshots in order so a slower write cannot undo a result.
    published = published.then(async () => {
      if (!await publish(update)) throw new ProviderError("Demande interrompue.");
    });
    return published;
  }

  const lastOperation = () => operations[operations.length - 1];
  const inStep = () => {
    const op = lastOperation();
    return director || (op?.status === "running" &&
      (op.tool === "repairPlan" || op.tool === "planBatch" || op.tool === "planLettering" || op.tool === "reviewGraphics"));
  };
  const middleware: ChatMiddleware = {
    name: "atelier",
    async onConfig(ctx, config) {
      if (ctx.phase !== "beforeModel") return;
      if (deadline !== undefined && Date.now() >= deadline) throw new ProviderError("Délai de préparation dépassé.");
      if (!inStep() && config?.tools.length) {
        // If a round yielded no new lookup, give the agent one chance to answer
        // from the existing results. Some providers can ignore toolChoice.
        if (toolsClosed) throw new ProviderError("L’agent répète ses consultations. Préparation arrêtée pour éviter une boucle.");
        toolsClosed = consulted.length >= maxTools || (calls > 0 && !consulted.some(item => item.call === calls));
      }
      calls++;
      lastCall = { startedAt: Date.now() };
      partial = "";
      // Recheck cancellation and reserve quota before each paid call, including after local tools.
      await send();
      if (toolsClosed && !inStep()) return { toolChoice: "none" };
    },
    async onBeforeToolCall(_, { toolName, toolCallId, args }) {
      if (toolsClosed || consulted.length >= maxTools)
        return { type: "skip", result: { error: "Limite des outils atteinte. Utilise les résultats disponibles." } };
      const tool = planningTools.find((name) => name === toolName);
      if (!tool) return;
      // Only a previous round has returned results the model can reuse.
      if (consulted.some(item => item.call < calls && item.name === tool && isDeepStrictEqual(item.args, args))) {
        return { type: "skip", result: { error: "Consultation déjà effectuée. Réutilise son résultat." } };
      }
      consulted.push({ name: tool, args, call: calls });
      const scope = checkScope(tool, args);
      if (scope) checks.set(operations.length, { scope, call: calls });
      pending.set(toolCallId, operations.length);
      const page = tool === "getPagePreview" && args && typeof args === "object" && "page" in args ? args.page : undefined;
      operations.push({
        tool, startedAt: Date.now(), status: "running", target: toolTarget(tool, args, context),
        focus: toolFocus(tool, args, context),
        reference: typeof page === "number" && Number.isSafeInteger(page) ? pages?.[page - 1]?.file : undefined,
      });
      await send();
    },
    async onAfterToolCall(_, { toolCallId, ok, result, duration }) {
      const index = pending.get(toolCallId);
      if (index === undefined) return;
      pending.delete(toolCallId);
      const status = !ok || needsReview(result) ? "review" : "done";
      const op = operations[index];
      const invalid = op.tool === "proposeChanges" && result && typeof result === "object" && "valid" in result && result.valid === false;
      operations[index] = {
        ...op, status, durationMs: duration, detail: toolDetail(op.tool, result, ok, context),
        focus: op.tool === "validateLayout" && ok ? layoutFocus(result, context) ?? op.focus : op.focus,
        invalidPlan: invalid ? true : undefined,
      };
      const check = checks.get(index);
      if (check && status === "done") {
        for (const [i, earlier] of checks) {
          if (earlier.call < check.call && earlier.scope === check.scope && operations[i].status === "review")
            operations[i] = { ...operations[i], status: "corrected" };
        }
      }
      await send();
    },
    async onChunk(ctx, chunk) {
      // Only display the assistant's public message. Commands, arguments and
      // reasoning never reach the panel before validation.
      if (inStep() || chunk.type !== "TEXT_MESSAGE_CONTENT" || Date.now() < nextUpdate || updates >= 30) return;
      const draft = parsePartialJSON(ctx.accumulatedContent);
      if (typeof draft?.message !== "string") return;
      nextUpdate = Date.now() + 450;
      if (partial === draft.message) return;
      partial = draft.message.slice(0, 4000);
      updates++;
      await send();
    },
    async onUsage(_, usage) {
      const phase = inStep() ? lastOperation() : undefined;
      const cost = typeof usage.cost === "number" && Number.isFinite(usage.cost) ? usage.cost : undefined;
      lastCall.cost = attemptCharge(turn.settings.chatModel, cost);
      if (phase?.status === "running") phase.cost = lastCall.cost;
      if (cost !== undefined) {
        spent += cost;
        priced++;
      }
      tokens += usage.totalTokens ?? 0;
      await send(cost);
    },
  };
  return {
    middleware, operations,
    get lastCall() { return lastCall; },
    flush() {
      partial = "";
      return send();
    },
  };
}
