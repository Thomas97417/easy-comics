import { v } from "convex/values";
import { internalMutation, type MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { contextSchema, planSchema } from "../../agent/commands";
import { providerForModel } from "../../agent/models";
import { validatePlan } from "../../agent/validate";
import { findThread, historyFor } from "./access";
import { missingConnection, sealedProviderKey } from "./credentials";
import { schedule } from "./turns";

const ticket = { id: v.id("agentTurns"), step: v.number() };
function current(turn: Doc<"agentTurns"> | null, step: number): turn is Doc<"agentTurns"> {
  return !!turn && turn.step === step && (turn.status === "planning" || turn.status === "drawing");
}

type Completion = NonNullable<Doc<"agentThreads">["completion"]>;

async function reportCompletion(ctx: MutationCtx, turn: Doc<"agentTurns">, status: Completion["status"]) {
  const thread = await findThread(ctx, turn);
  if (thread?.active !== turn._id) return;
  const at = Date.now();
  const notificationId = status === "approval" || status === "ready"
    ? await ctx.db.insert("comicNotifications", {
        recipientId: turn.ownerId,
        publishedAt: at,
        read: false,
        agent: {
          draftKey: turn.draftKey,
          conversationKey: turn.conversationKey,
          status,
          title: thread.title ?? "Conversation de l’atelier",
        },
      })
    : undefined;
  await ctx.db.patch(thread._id, {
    active: status === "answered" ? undefined : turn._id,
    working: false,
    completion: { id: `${turn._id}:${turn.step}`, status, unread: true, at, notificationId },
  });
}

async function failTurn(ctx: MutationCtx, turn: Doc<"agentTurns">, error: string) {
  await ctx.db.patch(turn._id, { status: "failed", running: false, error });
  await reportCompletion(ctx, turn, "failed");
}

export const take = internalMutation({
  args: ticket,
  handler: async (ctx, { id, step }) => {
    const turn = await ctx.db.get(id);
    if (!current(turn, step) || turn.running) return null;
    const model = turn.status === "planning" ? turn.settings.chatModel : turn.settings.imageModel;
    const provider = providerForModel(model);
    const sealed = await sealedProviderKey(ctx, turn.ownerId, provider);
    if (!sealed) {
      await failTurn(ctx, turn, missingConnection(provider));
      return null;
    }
    const previous = turn.status === "planning" ? await historyFor(ctx, turn).take(7) : [];
    const history = previous
      .slice(1)
      .reverse()
      .map((t, index, list) => ({
        request: t.text,
        response: index === list.length - 1 ? t.plan : t.plan?.slice(0, 8000),
        result: t.status,
      }));
    await ctx.db.patch(id, { running: true });
    return { turn, history, sealed, provider };
  },
});

export const fail = internalMutation({
  args: { ...ticket, error: v.string() },
  handler: async (ctx, { id, step, error }) => {
    const turn = await ctx.db.get(id);
    if (current(turn, step)) await failTurn(ctx, turn, error);
  },
});

export const complete = internalMutation({
  args: {
    ...ticket,
    cost: v.optional(v.number()),
    imagePrice: v.optional(v.number()),
    plan: v.optional(v.string()),
    storage: v.optional(v.id("_storage")),
  },
  handler: async (ctx, { id, step, cost, imagePrice, plan, storage }): Promise<boolean> => {
    const turn = await ctx.db.get(id);
    if (!current(turn, step) || !turn.running) return false;
    const totals = {
      spent: turn.spent + (cost ?? 0),
      costKnown: turn.costKnown && cost !== undefined,
      running: false,
    };
    if (turn.status === "planning" && plan && !storage) {
      const parsed = planSchema.parse(JSON.parse(plan));
      const { drawings } = validatePlan(parsed, contextSchema.parse(JSON.parse(turn.context)));
      const status = drawings.length ? "approval" : parsed.commands.length ? "ready" : "answered";
      await ctx.db.patch(id, { ...totals, plan, status, imagePrice });
      await reportCompletion(ctx, turn, status);
      return true;
    }
    if (turn.status !== "drawing" || !storage || !turn.plan) return false;
    const { drawings } = validatePlan(JSON.parse(turn.plan), contextSchema.parse(JSON.parse(turn.context)));
    const file = await ctx.db.insert("agentFiles", {
      ownerId: turn.ownerId,
      draftKey: turn.draftKey,
      storage,
    });
    const outputs = [...turn.outputs, file];
    const done = outputs.length === drawings.length;
    await ctx.db.patch(id, { ...totals, outputs, status: done ? "ready" : "drawing", step: step + 1 });
    if (done) await reportCompletion(ctx, turn, "ready");
    else await schedule(ctx, id, step + 1);
    return true;
  },
});
