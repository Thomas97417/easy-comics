import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import { mutation, type MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { comicText } from "../comics/shared";
import { contextSchema, maxAgentAttachments, planSchema } from "../../agent/commands";
import { revisePlan, validatePlan } from "../../agent/validate";
import { activeFor, cardsFor, identity, keyFor, owned, threadFor } from "./access";
import { references } from "./tables";

export async function schedule(ctx: MutationCtx, id: Id<"agentTurns">, step: number) {
  await ctx.scheduler.runAfter(0, internal.agent.worker.run, { id, step });
  // Scheduled actions may die without a response. Never automatically repeat a paid call.
  await ctx.scheduler.runAfter(300_000, internal.agent.steps.fail, {
    id,
    step,
    error: "Délai dépassé. Vérifiez la facturation OpenRouter avant de reprendre.",
  });
}

export const send = mutation({
  args: {
    draftKey: v.string(),
    requestId: v.string(),
    text: v.string(),
    context: v.string(),
    revisionOf: v.optional(v.id("agentTurns")),
    ...references,
  },
  handler: async (
    ctx,
    { draftKey, requestId, text, context, attachments, referencePages, sources, revisionOf },
  ): Promise<Id<"agentTurns">> => {
    const scope = await identity(ctx, draftKey);
    const prior = await ctx.db
      .query("agentTurns")
      .withIndex("by_request", (q) =>
        q.eq("ownerId", scope.ownerId).eq("draftKey", draftKey).eq("requestId", requestId),
      )
      .unique();
    if (prior) return prior._id;
    const thread = await threadFor(ctx, scope);
    if (thread.active !== revisionOf) throw new ConvexError("La demande en cours a changé.");
    if (revisionOf) {
      const previous = await ctx.db.get(revisionOf);
      if (previous?.status !== "approval") throw new ConvexError("Découpage déjà validé.");
      if (!attachments.length) {
        attachments = previous.attachments;
        referencePages = previous.referencePages;
      }
      await ctx.db.patch(revisionOf, { status: "dismissed" });
    }
    if (!(await keyFor(ctx, scope.ownerId))?.sealed)
      throw new ConvexError("Connectez votre compte OpenRouter.");
    if (
      context.length > 100_000 ||
      requestId.length > 64 ||
      !requestId ||
      attachments.length > maxAgentAttachments ||
      (referencePages?.length ?? 0) > attachments.length ||
      sources.length > 4
    )
      throw new ConvexError("Demande trop volumineuse.");
    const pageFiles = referencePages?.map(({ file }) => file) ?? [];
    if (new Set(pageFiles).size !== pageFiles.length || pageFiles.some((file) => !attachments.includes(file)))
      throw new ConvexError("Les pages de référence doivent être jointes à la demande.");
    const data = contextSchema.parse(JSON.parse(context));
    if (
      sources.some(
        (s) =>
          !data.selection.includes(s.layerId) ||
          !data.layers.some((l) => l.id === s.layerId && l.kind === "image"),
      )
    ) {
      throw new ConvexError("Source non sélectionnée.");
    }
    await Promise.all([...attachments, ...sources.map((s) => s.file)].map((file) => owned(ctx, scope, file)));
    const cards = (await cardsFor(ctx, scope)).map(({ kind, name, description, image }) => ({
      kind,
      name,
      description,
      image,
    }));
    const id = await ctx.db.insert("agentTurns", {
      ...scope,
      requestId,
      settings: thread.settings,
      text: comicText(text, 6000, "La demande", true),
      context: JSON.stringify(data),
      attachments,
      referencePages: referencePages?.map(({ file, name }) => ({
        file,
        name: comicText(name, 200, "Le nom de la page", true),
      })),
      sources,
      cards,
      status: "planning",
      outputs: [],
      step: 0,
      running: false,
      spent: 0,
      costKnown: true,
    });
    await ctx.db.patch(thread._id, { active: id });
    await schedule(ctx, id, 0);
    return id;
  },
});

export const approve = mutation({
  args: { id: v.id("agentTurns"), changes: v.array(v.object({ index: v.number(), value: v.string() })) },
  handler: async (ctx, { id, changes }) => {
    const { turn } = await activeFor(ctx, id);
    if (turn.status !== "approval" || !turn.plan) throw new ConvexError("Découpage déjà validé.");
    const plan = revisePlan(planSchema.parse(JSON.parse(turn.plan)), changes);
    const checked = validatePlan(plan, contextSchema.parse(JSON.parse(turn.context)));
    if (!checked.drawings.length) throw new ConvexError("Aucune illustration à générer.");
    await ctx.db.patch(id, { plan: JSON.stringify(checked.plan), status: "drawing", step: turn.step + 1 });
    await schedule(ctx, id, turn.step + 1);
  },
});

export const resume = mutation({
  args: { id: v.id("agentTurns") },
  handler: async (ctx, { id }) => {
    const { turn } = await activeFor(ctx, id);
    if (turn.status !== "failed") throw new ConvexError("Demande déjà en cours.");
    if (!(await keyFor(ctx, turn.ownerId))?.sealed) throw new ConvexError("Reconnectez OpenRouter.");
    await ctx.db.patch(id, {
      status: turn.plan ? "drawing" : "planning",
      error: undefined,
      step: turn.step + 1,
    });
    await schedule(ctx, id, turn.step + 1);
  },
});

export const finish = mutation({
  args: { id: v.id("agentTurns"), applied: v.boolean() },
  handler: async (ctx, { id, applied }) => {
    const { thread, turn } = await activeFor(ctx, id);
    if (applied && turn.status !== "ready") throw new ConvexError("Résultat indisponible.");
    await ctx.db.patch(id, { status: applied ? "applied" : "dismissed", running: false });
    await ctx.db.patch(thread._id, { active: undefined });
  },
});
