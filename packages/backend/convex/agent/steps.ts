import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { contextSchema, planSchema } from "../../agent/commands";
import { validatePlan } from "../../agent/validate";
import { findThread, historyFor, keyFor } from "./access";
import { schedule } from "./turns";

const ticket = { id: v.id("agentTurns"), step: v.number() };
function current(turn: Doc<"agentTurns"> | null, step: number) {
  return turn && turn.step === step && (turn.status === "planning" || turn.status === "drawing");
}

export const take = internalMutation({
  args: ticket,
  handler: async (ctx, { id, step }) => {
    const turn = await ctx.db.get(id);
    if (!turn || !current(turn, step) || turn.running) return null;
    const key = await keyFor(ctx, turn.ownerId);
    if (!key?.sealed) {
      await ctx.db.patch(id, { status: "failed", error: "Reconnectez votre compte OpenRouter." });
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
    return { turn, history, sealed: key.sealed };
  },
});

export const fail = internalMutation({
  args: { ...ticket, error: v.string() },
  handler: async (ctx, { id, step, error }) => {
    const turn = await ctx.db.get(id);
    if (current(turn, step)) await ctx.db.patch(id, { status: "failed", running: false, error });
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
    if (!turn || !current(turn, step) || !turn.running) return false;
    const totals = {
      spent: turn.spent + (cost ?? 0),
      costKnown: turn.costKnown && cost !== undefined,
      running: false,
    };
    if (turn.status === "planning" && plan && !storage) {
      const parsed = planSchema.parse(JSON.parse(plan));
      const { drawings } = validatePlan(parsed, contextSchema.parse(JSON.parse(turn.context)));
      const status = drawings.length ? "approval" : parsed.commands.length ? "ready" : "answered";
      if (status === "answered") {
        const thread = await findThread(ctx, turn);
        if (thread?.active === id) await ctx.db.patch(thread._id, { active: undefined });
      }
      await ctx.db.patch(id, { ...totals, plan, status, imagePrice });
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
    if (!done) await schedule(ctx, id, step + 1);
    return true;
  },
});
