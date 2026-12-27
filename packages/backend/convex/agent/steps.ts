import { fileId } from "../files/model";
import { ConvexError, getConvexSize, v } from "convex/values";
import { reserve, settle } from "../billing/quota";
import { internalMutation, mutation, type MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { clearDraft, closeOperations, closePlanning, planningOperation, planningUsage } from "../../agent/activity";
import { planDetail } from "../../agent/activity-details";
import { contextSchema, planSchema } from "../../agent/commands";
import { attemptCharge, chatCosts, imageTotals } from "../../agent/costs";
import { providerForModel } from "../../agent/models";
import { pendingRetouch, retouchResult } from "../../agent/retouch";
import { validatePlan } from "../../agent/validate";
import { activeFor, findThread } from "./access";
import { invalidateOpenRouterBalance, missingConnection, sealedProviderKey } from "./credentials";
import { rememberNarrative } from "./memory";
import { planningHistory } from "./review";
import { narrativeNote, planningDraft, storyProposal } from "./tables";
import { discardBoards, loadBoards } from "./storyWorkspace";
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
    running: false, partial: undefined, pendingInput: undefined, pauseRequested: undefined,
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
      running: true, pendingInput: undefined,
      ...(turn.status === "drawing" && {
        operations: [
          ...(turn.operations ?? []),
          { tool: "illustration", image: retouch?.image ?? turn.outputs.length + 1, model, startedAt: Date.now(),
            status: "running", detail: retouch ? "Correction du raccord" : undefined },
        ],
      }),
    });
    const boards = turn.workspace && !turn.plan && !turn.checkpoint ? await loadBoards(ctx, turn) : undefined;
    return { turn, history, sealed, provider, suggestTitle, boards };
  },
});

// Keep the active turn resumable without sending an error notification.
async function pausePlanning(ctx: MutationCtx, turn: Doc<"agentTurns">) {
  await settle(ctx, turn);
  await ctx.db.patch(turn._id, {
    status: "failed", pauseRequested: true, running: false, partial: undefined, pendingInput: undefined,
    checkpoint: turn.checkpoint, operations: closeOperations(turn.operations, "interrupted"),
    planningUsage: closePlanning(turn.planningUsage),
  });
  const thread = await findThread(ctx, turn);
  if (thread?.active === turn._id) await ctx.db.patch(thread._id, { working: false, completion: undefined });
  await invalidateOpenRouterBalance(ctx, turn.ownerId, turn.settings.chatModel);
}

export const pause = mutation({
  args: { id: ticket.id },
  handler: async (ctx, { id }) => {
    const { turn } = await activeFor(ctx, id);
    if (turn.status !== "planning" || turn.pauseRequested) return;
    // Let an admitted call settle and save its result. Do not start another.
    if (turn.running) await ctx.db.patch(id, { pauseRequested: true });
    else await pausePlanning(ctx, turn);
  },
});

// Rotate the ticket and enqueue its successor in the same transaction. An
// expired worker, its watchdog, or a duplicate delivery cannot advance twice.
export const advance = internalMutation({
  args: {
    ...ticket, operations: v.array(planningOperation),
    next: v.union(v.object({ draft: planningDraft }), v.object({
      pendingInput: v.string(), storyProposals: v.optional(v.array(storyProposal)),
    })),
  },
  handler: async (ctx, { id, step, operations, next }): Promise<boolean> => {
    const turn = await ctx.db.get(id);
    if (!current(turn, step) || turn.status !== "planning" || !turn.running) return false;
    let checkpoint = turn.checkpoint;
    if ("draft" in next) {
      const { plan } = validatePlan(JSON.parse(next.draft.plan), contextSchema.parse(JSON.parse(turn.context)));
      const previous = checkpoint ? planSchema.parse(JSON.parse(checkpoint.plan)).commands : [];
      if (plan.commands.length <= previous.length ||
          JSON.stringify(plan.commands.slice(0, previous.length)) !== JSON.stringify(previous) ||
          operations.some(op => op.status === "running")) {
        throw new ConvexError("Étape de préparation invalide.");
      }
      checkpoint = {
        ...next.draft, plan: JSON.stringify(plan),
        stages: (checkpoint?.stages ?? 0) + 1, operationCount: operations.length,
      };
    }
    if (turn.pauseRequested) {
      await pausePlanning(ctx, { ...turn, checkpoint, operations, planningUsage: clearDraft(turn.planningUsage) });
      return true;
    }
    const update = {
      checkpoint, operations, partial: undefined, planningUsage: clearDraft(turn.planningUsage), running: false, step: step + 1,
      pendingInput: "pendingInput" in next ? next.pendingInput : undefined,
      ...("pendingInput" in next && next.storyProposals && { storyProposals: next.storyProposals }),
    };
    // Measure the actual handoff (including system fields) before committing
    // the successor. A storage failure must not look like a provider outage.
    if (getConvexSize({ ...turn, ...update, reservation: undefined }) > 1024 * 1024) {
      await failTurn(ctx, turn, "Le contexte de cette préparation est trop volumineux. Réduisez les références ou divisez la demande.");
      return false;
    }
    await settle(ctx, turn);
    await ctx.db.patch(id, update);
    await schedule(ctx, id, step + 1);
    return true;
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
    if (update.calls > (turn.calls ?? 0)) {
      if (turn.pauseRequested) {
        await pausePlanning(ctx, turn);
        return false;
      }
      if (providerForModel(turn.settings.chatModel) === "trame" && !await admit(ctx, turn, "chat")) return false;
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
        running: false, partial: undefined, checkpoint: undefined, plan, status, imagePrice,
        workspace: await discardBoards(ctx, turn),
        // A stop may race the final response. Keep it available for manual review.
        ...(turn.pauseRequested && { pauseRequested: undefined, settings: { ...turn.settings, direct: false, director: false } }),
        planningUsage: closePlanning(turn.planningUsage, turn.storyProposals?.length && !parsed.commands.length
          ? "Proposition pour Trame" : planDetail(parsed)),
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
