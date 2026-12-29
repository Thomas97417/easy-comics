"use node";
import { StandardSchemaValidationError, type ChatMiddleware, type ModelMessage } from "@tanstack/ai";
import { studioToolNames, type PlanningOperation, type PlanningUsage } from "../../agent/activity";
import { layoutFocus, readingResult, toolDetail, toolFocus, toolTarget } from "../../agent/activity-details";
import type { AgentContext } from "../../agent/commands";
import { attemptCharge } from "../../agent/costs";
import { providerForModel } from "../../agent/models";
import type { Doc } from "../_generated/dataModel";
import { ProviderError, type Reference } from "./generation";
import { planStream } from "./planStream";
import { toolRounds, type ToolHistory } from "./toolRounds";
import { writingStream } from "./writingStream";

export type { ToolHistory } from "./toolRounds";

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
  // Only explicitly selected prose may leave the tool stream. Keep raw inputs and results private.
  const rounds = toolRounds(history, operations, boards, turn.storyProposals);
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
  const writing = writingStream(boards, prior?.writing?.filter(group =>
    turn.storyProposals?.some(proposal => proposal.scope === group.scope)));
  let stream = planStream(writing);

  const included = providerForModel(turn.settings.chatModel) === "trame";
  function send(usageCost?: number) {
    const { partial, ...preview } = stream.current;
    const update: Progress = {
      operations: operations.map(op => ({ ...op })), partial, calls: (turn.calls ?? 0) + calls,
      planningUsage: {
        ...preview, startedAt, calls: (prior?.calls ?? 0) + calls, tokens: (prior?.tokens ?? 0) + tokens,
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
  // A JSON retry may still produce the missing Trame tool calls. Keep the
  // normal tool guards and live preview even while its correction is visible.
  const priorOperation = lastOperation();
  const retry = history?.retryAfter !== undefined && history.retryAfter === prior?.calls &&
    priorOperation?.tool === "repairPlan" && priorOperation.status === "running" ? priorOperation : undefined;
  const inStep = () => {
    const op = lastOperation();
    return director || (op !== retry && op?.status === "running" &&
      (op.tool === "repairPlan" || op.tool === "planBatch" || op.tool === "planLettering" || op.tool === "reviewGraphics"));
  };
  const middleware: ChatMiddleware = {
    name: "atelier",
    async onConfig(ctx, config) {
      if (ctx.phase !== "beforeModel") return;
      const tools = config?.tools.filter(tool => rounds.available(tool.name));
      if (!inStep() && config?.tools.length) {
        // A provider ignoring toolChoice must never start another paid call.
        if (rounds.closed) throw new ProviderError("L’agent répète ses consultations. Préparation arrêtée pour éviter une boucle.");
        rounds.checkProgress((prior?.calls ?? 0) + calls, !!tools?.length);
      }
      calls++;
      lastCall = { startedAt: Date.now() };
      stream = planStream(writing);
      // Recheck cancellation and reserve quota before each paid call, including after local tools.
      await send();
      if (rounds.closed && !inStep()) return {
        toolChoice: "none",
        systemPrompts: [
          "Les consultations sont terminées. Conclus avec les résultats disponibles en JSON. Signale les demandes restées sans proposition validée.",
          ...config.systemPrompts,
        ],
      };
      if (tools?.length && tools.length !== config.tools.length) return { tools };
    },
    async onBeforeToolCall(_, { toolName, toolCallId, args }) {
      const tool = studioToolNames.find((name) => name === toolName);
      if (!tool) return;
      const skip = rounds.begin(tool, toolCallId, args, (prior?.calls ?? 0) + calls);
      stream = planStream(writing);
      if (skip) {
        writing.finish(toolCallId, false);
        await send();
        return { type: "skip", result: { error: skip } };
      }
      writing.executing(toolCallId, tool, args);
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
    async onAfterToolCall(_, { toolCallId, ok, result, duration, error }) {
      const item = rounds.take(toolCallId);
      if (!item) return;
      const { index } = item;
      const status = !ok || needsReview(result) ? "review" : "done";
      const op = operations[index];
      const path = error instanceof StandardSchemaValidationError ? error.issues[0]?.path : undefined;
      const field = path?.filter(key => typeof key === "string").pop();
      const invalid = op.tool === "proposeChanges" && result && typeof result === "object" && "valid" in result && result.valid === false;
      operations[index] = {
        ...op, status, durationMs: duration, detail: toolDetail(op.tool, result, ok, context, field),
        focus: op.tool === "validateLayout" && ok ? layoutFocus(result, context) ?? op.focus : op.focus,
        ...(status === "done" && readingResult(op.tool, result, turn, boards)),
        invalidPlan: invalid ? true : undefined,
      };
      writing.finish(toolCallId, status === "done" && !!result && typeof result === "object" &&
        "pendingApproval" in result && result.pendingApproval === true);
      rounds.finish(item, result);
      await send();
    },
    async onChunk(ctx, chunk) {
      if (director || (inStep() && lastOperation()?.tool === "repairPlan")) return;
      if (stream.read(chunk, ctx.accumulatedContent, !inStep())) await send();
    },
    async onUsage(_, usage) {
      const phase = inStep() ? lastOperation() : retry;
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
    middleware, operations, retry,
    retryProposal: () => rounds.retryProposal((prior?.calls ?? 0) + calls),
    history: rounds.history,
    get lastCall() { return lastCall; },
    flush(message = "") {
      stream = planStream(writing, message);
      return send();
    },
  };
}
