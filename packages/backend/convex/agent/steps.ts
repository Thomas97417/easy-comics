import { fileId } from "../files/model";
import { ConvexError, v } from "convex/values";
import { reserve, settle } from "../billing/quota";
import { internalMutation, type MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { closeOperations, closePlanning, planningOperation, planningUsage } from "../../agent/activity";
import { planDetail } from "../../agent/activity-details";
import { annotationSources } from "../../agent/annotations";
import { contextSchema, planSchema } from "../../agent/commands";
import { attemptCharge, chatCosts, imageTotals } from "../../agent/costs";
import { providerForModel } from "../../agent/models";
import { pendingRetouch, retouchResult } from "../../agent/retouch";
import { validatePlan } from "../../agent/validate";
import { annotatedTurn, findThread, historyFor } from "./access";
import { invalidateOpenRouterBalance, missingConnection, sealedProviderKey } from "./credentials";
import { rememberNarrative } from "./memory";
import { reviewedPlan } from "./review";
import { narrativeNote } from "./tables";
import { schedule } from "./turns";

const ticket = { id: v.id("agentTurns"), step: v.number() };
function current(turn: Doc<"agentTurns"> | null, step: number): turn is Doc<"agentTurns"> & { status: "planning" | "drawing" } {
  return !!turn && turn.step === step && (turn.status === "planning" || turn.status === "drawing");
}

type Completion = NonNullable<Doc<"agentThreads">["completion"]>;

async function reportCompletion(ctx: MutationCtx, turn: Doc<"agentTurns">, status: Completion["status"], suggestion?: string) {
  const thread = await findThread(ctx, turn);
  if (thread?.active !== turn._id) return;
  // Renaming clears pendingTitleFor, including while the first request is running.
  const title = thread.pendingTitleFor === turn._id && suggestion ? suggestion : thread.title;
  const at = Date.now();
  const archived = thread.archivedAt !== undefined;
  const notificationId = !archived && (status === "approval" || status === "ready")
    ? await ctx.db.insert("comicNotifications", {
        recipientId: turn.ownerId,
        publishedAt: at,
        read: false,
        agent: {
          draftKey: turn.draftKey,
          conversationKey: turn.conversationKey,
          status,
          title: title ?? "Conversation de l’atelier",
        },
      })
    : undefined;
  await ctx.db.patch(thread._id, {
    title,
    pendingTitleFor: status === "failed" ? thread.pendingTitleFor : undefined,
    active: status === "answered" ? undefined : turn._id,
    working: false,
    completion: { id: `${turn._id}:${turn.step}`, status, unread: !archived, at, notificationId },
  });
}

async function failTurn(ctx: MutationCtx, turn: Doc<"agentTurns">, error: string, imageCost?: number) {
  await settle(ctx, turn, imageCost);
  const drawing = turn.status === "drawing" && turn.running;
  const retouch = pendingRetouch(turn);
  const chatCost = turn.planningUsage?.cost;
  if (drawing && imageCost) await invalidateOpenRouterBalance(ctx, turn.ownerId, turn.settings.imageModel);
  if (turn.status === "planning" && typeof chatCost === "object" && chatCost.amount > 0) {
    await invalidateOpenRouterBalance(ctx, turn.ownerId, turn.settings.chatModel);
  }
  await ctx.db.patch(turn._id, {
    running: false, partial: undefined,
    ...(retouch ? {
      status: "ready" as const, direction: retouchResult(turn, retouch.image, { error }).direction,
    } : { status: "failed" as const, error }),
    planningUsage: closePlanning(turn.planningUsage),
    operations: closeOperations(turn.operations, "interrupted", drawing ? attemptCharge(turn.settings.imageModel, imageCost) : undefined),
    ...(drawing && imageTotals(turn, imageCost, retouch && retouch.image - 1)),
  });
  await reportCompletion(ctx, turn, retouch ? "ready" : "failed");
}

async function admit(ctx: MutationCtx, turn: Doc<"agentTurns">, bucket: "images" | "chat") {
  try {
    await reserve(ctx, turn, bucket);
    return true;
  } catch (error) {
    if (!(error instanceof ConvexError)) throw error;
    await failTurn(ctx, turn, String(error.data));
    return false;
  }
}

async function planningHistory(ctx: MutationCtx, turn: Doc<"agentTurns">) {
  const recent = await historyFor(ctx, turn).take(7);
  const previous = recent.slice(1);
  const sources = annotationSources(turn.annotations);
  // A referenced plan can predate the six most recent exchanges. Keep its original command indices.
  for (const sourceId of sources) {
    if (previous.some((item) => item._id === sourceId)) continue;
    const source = await annotatedTurn(ctx, turn, sourceId);
    if (source) previous.push(source);
  }
  return previous.sort((a, b) => a._creationTime - b._creationTime).map((item, index, list) => {
    const annotated = sources.has(item._id);
    const plan = item.excluded?.length && !annotated
      ? JSON.stringify(reviewedPlan(item, item.excluded).plan)
      : item.plan;
    return {
      request: item.text,
      annotations: item.annotations,
      sourceTurnId: annotated ? item._id : undefined,
      revisionTarget: item._id === turn.revisionOf || undefined,
      response: index === list.length - 1 || annotated ? plan : plan?.slice(0, 8000),
      excluded: annotated ? item.excluded : undefined,
      result: item.status,
    };
  });
}

export const take = internalMutation({
  args: ticket,
  handler: async (ctx, { id, step }) => {
    const turn = await ctx.db.get(id);
    if (!current(turn, step) || turn.running) return null;
    const model = turn.status === "planning" ? turn.settings.chatModel : turn.settings.imageModel;
    const provider = providerForModel(model);
    const sealed = await sealedProviderKey(ctx, turn.ownerId, provider);
    if (provider === "trame") {
      if (turn.status === "drawing" && !await admit(ctx, turn, "images")) return null;
    } else if (!sealed) {
      await failTurn(ctx, turn, missingConnection(provider));
      return null;
    }
    const history = turn.status === "planning" ? await planningHistory(ctx, turn) : [];
    const retouch = pendingRetouch(turn);
    const suggestTitle = turn.status === "planning" && !history.length && (await findThread(ctx, turn))?.pendingTitleFor === id;
    await ctx.db.patch(id, {
      running: true,
      ...(turn.status === "drawing" && {
        operations: [
          ...(turn.operations ?? []),
          { tool: "illustration", image: retouch?.image ?? turn.outputs.length + 1, model, startedAt: Date.now(),
            status: "running", detail: retouch ? "Correction du raccord" : undefined },
        ],
      }),
    });
    return { turn, history, sealed, provider, suggestTitle };
  },
});

// Only the worker holding this step may publish. Totals are absolute so a repeated
// progress event cannot charge twice. Validation of the final plan comes later.
export const progress = internalMutation({
  args: {
    ...ticket,
    partial: v.string(),
    activity: v.optional(v.array(v.string())),
    operations: v.optional(v.array(planningOperation)),
    planningUsage: v.optional(planningUsage),
    calls: v.number(),
    tokens: v.number(),
    spent: v.number(),
    costKnown: v.boolean(),
    usageCost: v.optional(v.number()),
  },
  handler: async (ctx, { id, step, usageCost, ...update }): Promise<boolean> => {
    const turn = await ctx.db.get(id);
    if (!turn || turn.step !== step || update.calls < (turn.calls ?? 0)) return false;
    if (turn.reservation?.bucket === "chat" && usageCost !== undefined) await settle(ctx, turn, usageCost);
    if (turn.status !== "planning" || !turn.running) return false;
    if (providerForModel(turn.settings.chatModel) === "trame" && update.calls > (turn.calls ?? 0)) {
      if (!await admit(ctx, turn, "chat")) return false;
    }
    await ctx.db.patch(id, { ...update, costs: chatCosts(turn.settings.chatModel, update) });
    return true;
  },
});

export const fail = internalMutation({
  args: { ...ticket, error: v.string(), imageCost: v.optional(v.number()) },
  handler: async (ctx, { id, step, error, imageCost }) => {
    const turn = await ctx.db.get(id);
    if (current(turn, step)) await failTurn(ctx, turn, error, imageCost);
    else if (turn?.step === step && turn.status === "dismissed") await settle(ctx, turn, imageCost);
  },
});

export const complete = internalMutation({
  args: {
    ...ticket,
    cost: v.optional(v.number()),
    imagePrice: v.optional(v.number()),
    plan: v.optional(v.string()),
    title: v.optional(v.string()),
    notes: v.optional(v.array(narrativeNote)),
    storage: v.optional(fileId),
  },
  handler: async (ctx, { id, step, cost, imagePrice, plan, notes, title, storage }): Promise<boolean> => {
    const turn = await ctx.db.get(id);
    if (turn?.step === step && turn.status === "dismissed") {
      await settle(ctx, turn, cost);
      return false;
    }
    if (!current(turn, step) || !turn.running) return false;
    await settle(ctx, turn, cost);
    if (turn.status === "planning" && plan && !storage) {
      const parsed = planSchema.parse(JSON.parse(plan));
      const { drawings } = validatePlan(parsed, contextSchema.parse(JSON.parse(turn.context)));
      const status = drawings.length ? "approval" : parsed.commands.length ? "ready" : "answered";
      if (notes?.length) await rememberNarrative(ctx, turn, notes);
      await ctx.db.patch(id, {
        running: false, partial: undefined, plan, status, imagePrice,
        planningUsage: closePlanning(turn.planningUsage, planDetail(parsed)),
        // Only final plan validation supersedes an invalid simulation. Layout checks are independent.
        operations: closeOperations(turn.operations, "interrupted")?.map(op =>
          op.tool === "proposeChanges" && op.status === "review" && op.invalidPlan && parsed.commands.length
            ? { ...op, status: "corrected" as const, detail: "Plan final validé" } : op),
      });
      await invalidateOpenRouterBalance(ctx, turn.ownerId, turn.settings.chatModel);
      await reportCompletion(ctx, turn, status, title);
      return true;
    }
    if (turn.status !== "drawing" || !storage || !turn.plan) return false;
    const { drawings } = validatePlan(JSON.parse(turn.plan), contextSchema.parse(JSON.parse(turn.context)));
    const file = await ctx.db.insert("agentFiles", {
      ownerId: turn.ownerId,
      draftKey: turn.draftKey,
      storage,
    });
    const retouch = pendingRetouch(turn);
    const corrected = retouch && retouchResult(turn, retouch.image, { file });
    const outputs = corrected ? turn.outputs : [...turn.outputs, file];
    const done = corrected?.done ?? outputs.length === drawings.length;
    await ctx.db.patch(id, {
      ...imageTotals(turn, cost, retouch && retouch.image - 1),
      ...(corrected && { direction: corrected.direction }),
      operations: closeOperations(turn.operations, "done", attemptCharge(turn.settings.imageModel, cost)),
      running: false,
      outputs,
      status: done ? "ready" : "drawing",
      step: step + 1,
    });
    await invalidateOpenRouterBalance(ctx, turn.ownerId, turn.settings.imageModel);
    if (done) await reportCompletion(ctx, turn, "ready");
    else await schedule(ctx, id, step + 1);
    return true;
  },
});
