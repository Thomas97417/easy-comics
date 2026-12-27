"use node";
import { isDeepStrictEqual } from "node:util";
import type { ChatMiddleware, ModelMessage } from "@tanstack/ai";
import { studioToolNames, type PlanningOperation, type PlanningUsage } from "../../agent/activity";
import { checkScope, layoutFocus, readingResult, toolDetail, toolFocus, toolTarget } from "../../agent/activity-details";
import type { AgentContext } from "../../agent/commands";
import { attemptCharge } from "../../agent/costs";
import { providerForModel } from "../../agent/models";
import type { Doc } from "../_generated/dataModel";
import { ProviderError, type Reference } from "./generation";
import { planStream } from "./planStream";

const maxTools = 8;

type Consultation = { name: PlanningOperation["tool"]; args: unknown; call: number; index: number };
export type ToolHistory = { messages: ModelMessage[]; consulted: Consultation[]; closed: boolean };

// Only an actual SDK tool round can produce this value, never JSON from the model.
export class ToolRound {
  constructor(readonly messages: ModelMessage[]) {}
}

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
  { context, pages, director, history, boards }: {
    boards?: { chapter?: string; series?: string };
    context?: AgentContext; pages?: Reference[]; director?: boolean; history?: ToolHistory;
  } = {},
) {
  const operations = director ? [] : (turn.operations ?? []).filter((op): op is PlanningOperation => op.tool !== "illustration");
  // Provider IDs, tool inputs and results must stay out of public progress.
  const pending = new Map<string, number>();
  const checks = new Map<number, { scope: string; call: number }>();
  const consulted = history?.consulted ?? [];
  for (const { index, name, args, call } of consulted) {
    const scope = checkScope(name, args);
    if (scope) checks.set(index, { scope, call });
  }
  let published = Promise.resolve();
  let lastCall: Pick<PlanningOperation, "startedAt" | "cost"> = { startedAt: Date.now() };
  let calls = 0;
  let priced = 0;
  // Attempt totals span workers. turn.calls/spent also include earlier attempts.
  const prior = director ? undefined : turn.planningUsage;
  const priorCost = prior?.cost && prior.cost !== "included" ? prior.cost : undefined;
  const startedAt = prior?.startedAt ?? Date.now();
  let tokens = 0;
  let spent = 0;
  let toolsClosed = history?.closed ?? false;
  let stream = planStream();

  const included = providerForModel(turn.settings.chatModel) === "trame";
  function send(usageCost?: number) {
    const { partial, draft, preparingTool } = stream.current;
    const update: Progress = {
      operations: operations.map(op => ({ ...op })), partial, calls: (turn.calls ?? 0) + calls,
      planningUsage: {
        startedAt, draft, preparingTool, calls: (prior?.calls ?? 0) + calls, tokens: (prior?.tokens ?? 0) + tokens,
        cost: included ? "included" : { amount: (priorCost?.amount ?? 0) + spent, known: (priorCost?.known ?? true) && priced === calls },
      },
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
      if (!inStep() && config?.tools.length) {
        // If a round yielded no new lookup, give the agent one chance to answer
        // from the existing results. Some providers can ignore toolChoice.
        if (toolsClosed) throw new ProviderError("L’agent répète ses consultations. Préparation arrêtée pour éviter une boucle.");
        const previous = (prior?.calls ?? 0) + calls;
        toolsClosed = consulted.length >= maxTools || (previous > 0 && !consulted.some(item => item.call === previous));
      }
      calls++;
      lastCall = { startedAt: Date.now() };
      stream = planStream();
      // Recheck cancellation and reserve quota before each paid call, including after local tools.
      await send();
      if (toolsClosed && !inStep()) return { toolChoice: "none" };
    },
    async onBeforeToolCall(_, { toolName, toolCallId, args }) {
      if (toolsClosed || consulted.length >= maxTools)
        return { type: "skip", result: { error: "Limite des outils atteinte. Utilise les résultats disponibles." } };
      const tool = studioToolNames.find((name) => name === toolName);
      if (!tool) return;
      stream = planStream();
      // Only a previous round has returned results the model can reuse.
      const call = (prior?.calls ?? 0) + calls;
      if (consulted.some(item => item.call < call && item.name === tool && isDeepStrictEqual(item.args, args))) {
        return { type: "skip", result: { error: "Consultation déjà effectuée. Réutilise son résultat." } };
      }
      consulted.push({ name: tool, args, call, index: operations.length });
      const scope = checkScope(tool, args);
      if (scope) checks.set(operations.length, { scope, call });
      pending.set(toolCallId, operations.length);
      const page = tool === "getPagePreview" && args && typeof args === "object" && "page" in args ? args.page : undefined;
      const reference = typeof page === "number" && Number.isSafeInteger(page) ? pages?.[page - 1]?.file : undefined;
      const source = reference && turn.narrative?.find(p => p.preview === reference);
      operations.push({
        tool, toolCall: true, startedAt: Date.now(), status: "running",
        target: source ? "Page " + source.page : toolTarget(tool, args, context),
        focus: toolFocus(tool, args, context), reference,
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
        ...(status === "done" && readingResult(op.tool, result, turn, boards)),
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
      if (director || (inStep() && lastOperation()?.tool === "repairPlan")) return;
      if (stream.read(chunk, ctx.accumulatedContent, !inStep())) await send();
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
    history: (messages: ModelMessage[]): ToolHistory => ({
      messages: [...(history?.messages ?? []), ...messages], consulted, closed: toolsClosed,
    }),
    get lastCall() { return lastCall; },
    flush() {
      stream = planStream();
      return send();
    },
  };
}
