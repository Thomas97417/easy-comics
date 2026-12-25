import { ConvexError, v } from "convex/values";
import { canDirect } from "../../agent/direction";
import { attemptCharge } from "../../agent/costs";
import { contextSchema, isImageCommand, planSchema } from "../../agent/commands";
import { providerForModel } from "../../agent/models";
import { validatePlan } from "../../agent/validate";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, internalQuery, mutation } from "../_generated/server";
import { reserve, settle } from "../billing/quota";
import { markNotificationRead } from "../comicNotifications";
import { rateLimiter } from "../rateLimits";
import { activeFor, annotatedTurn, identity, threadFor } from "./access";
import { invalidateOpenRouterBalance, requireProvider, sealedProviderKey } from "./credentials";
import { continuityIssue, conversationArgs, currentSettings } from "./tables";
import { schedule } from "./turns";

// Reopen a self-contained creation on a fresh page. The source and its files stay intact.
export const replay = mutation({
  args: { ...conversationArgs, source: v.id("agentTurns") },
  handler: async (ctx, { draftKey, conversationKey, source }): Promise<Id<"agentTurns">> => {
    const scope = { ...await identity(ctx, draftKey), conversationKey };
    const previous = await annotatedTurn(ctx, scope, source);
    if (!previous?.plan || previous.status !== "applied" || previous.excluded?.length || !previous.outputs.length)
      throw new ConvexError("Cette création n’est pas disponible.");
    const thread = await threadFor(ctx, scope);
    if (thread.active || !thread.settings.director) throw new ConvexError("Activez le mode Directeur dans une conversation libre.");
    await rateLimiter.limit(ctx, "agentRequest", { key: scope.ownerId, throws: true });
    await requireProvider(ctx, scope.ownerId, thread.settings.chatModel, "chat");
    const context = contextSchema.parse(JSON.parse(previous.context));
    const base = planSchema.parse(JSON.parse(previous.plan));
    const page = context.pages.find(p => p.id === context.active);
    if (!page || !canDirect(base) || base.commands.some(c => c.pageId !== page.id || c.tool === "editImage") ||
      base.commands.filter(isImageCommand).length !== previous.outputs.length)
      throw new ConvexError("Cette planche dépend de calques précédents.");
    const pageId = crypto.randomUUID();
    const { plan } = validatePlan({
      message: "Même demande et mêmes illustrations. La version d’origine reste sur sa page.",
      commands: [
        { tool: "createPage", pageId, name: "Version Directeur", width: page.width, height: page.height,
          background: page.background, margin: page.margin, gapAfter: page.gapAfter },
        ...base.commands.map(c => ({ ...c, pageId })),
      ],
    }, context);
    const id = await ctx.db.insert("agentTurns", {
      ...scope, replayedFrom: source, requestId: crypto.randomUUID(),
      context: previous.context, text: previous.text, annotations: previous.annotations,
      plan: JSON.stringify(plan), outputs: previous.outputs,
      attachments: [], sources: [], cards: [], step: 0, spent: 0, costKnown: true, running: false,
      status: "ready", settings: { ...currentSettings(thread.settings), direct: false },
    });
    await ctx.db.patch(thread._id, { active: id, working: false, completion: undefined });
    return id;
  },
});

const ticket = { id: v.id("agentTurns"), step: v.number() };

// A critique is never permission to buy an illustration. Freeze the exact
// subset once, then use the normal per-image worker, quota and expiry ticket.
export const resolveIssues = mutation({
  args: { id: ticket.id, images: v.array(v.number()) },
  handler: async (ctx, { id, images }) => {
    const { turn, thread } = await activeFor(ctx, id);
    const direction = turn.direction;
    if (turn.status !== "ready" || turn.running || direction?.stage !== "review" || !direction.issues?.length)
      throw new ConvexError("Cette vérification est terminée.");
    if (!images.length) {
      await ctx.db.patch(id, { direction: { ...direction, stage: direction.plan ? "proposed" : "complete" } });
      return;
    }
    const selected = new Set(images);
    const issues = direction.issues.map(issue => selected.has(issue.image) ? { ...issue, approved: true } : issue);
    if (issues.filter(issue => issue.approved).length !== images.length)
      throw new ConvexError("Sélection d’illustrations invalide.");
    await rateLimiter.limit(ctx, "agentRequest", { key: turn.ownerId, throws: true });
    await requireProvider(ctx, turn.ownerId, turn.settings.imageModel, "images", turn.imagePrice, images.length);
    const step = turn.step + 1;
    await markNotificationRead(ctx, thread.ownerId, thread.completion?.notificationId);
    await ctx.db.patch(id, { step, status: "drawing", direction: { ...direction, issues } });
    await ctx.db.patch(thread._id, { working: true, completion: undefined });
    await schedule(ctx, id, step);
  },
});

type Turn = Doc<"agentTurns">;
function reviewing(turn: Turn | null, step: number): turn is Turn & { direction: NonNullable<Turn["direction"]> } {
  return !!turn && turn.step === step && turn.status === "ready" &&
    (turn.direction?.stage === "looking" || turn.direction?.stage === "comparing");
}

// Browser-created previews expire with the normal pending-upload TTL. Never repeat a paid
// stage on re-render, reconnect, double-click or from another tab.
export const begin = mutation({
  args: {
    id: ticket.id, compare: v.boolean(), fingerprint: v.string(), renders: v.array(v.id("agentFiles")),
    geometry: v.string(), warnings: v.boolean(),
  },
  handler: async (ctx, { id, compare, fingerprint, renders, geometry, warnings }): Promise<void> => {
    const { turn } = await activeFor(ctx, id);
    if (!turn.settings.director || turn.status !== "ready" || !turn.plan) throw new ConvexError("Composition indisponible.");
    if (compare ? turn.direction?.stage !== "proposed" : !!turn.direction) return;
    if (compare && turn.direction?.fingerprint !== fingerprint) throw new ConvexError("La planche a changé.");
    const plan = planSchema.parse(JSON.parse(turn.plan));
    const pages = new Set(plan.commands.map(c => c.pageId));
    if (!canDirect(plan) || renders.length !== pages.size * (compare ? 2 : 1) ||
      !/^[a-f0-9]{64}$/.test(fingerprint) || geometry.length > 60000) throw new ConvexError("Aperçu invalide.");
    for (const file of renders) {
      const row = await ctx.db.get(file);
      if (!row?.pending || row.ownerId !== turn.ownerId || row.draftKey !== turn.draftKey)
        throw new ConvexError("Aperçu expiré.");
    }
    await requireProvider(ctx, turn.ownerId, turn.settings.chatModel, "chat");
    const step = turn.step + 1;
    await ctx.db.patch(id, {
      step, direction: { ...turn.direction, stage: compare ? "comparing" : "looking", fingerprint },
      operations: [...(turn.operations ?? []), {
        tool: compare ? "compareComposition" : "directComposition", status: "running", startedAt: Date.now(),
        target: pages.size === 1 ? "1 page" : pages.size + " pages",
      }],
    });
    await ctx.scheduler.runAfter(0, internal.agent.directorWorker.run, { id, step, renders, geometry, warnings });
    await ctx.scheduler.runAfter(300000, internal.agent.director.finish, {
      id, step, error: "Délai dépassé. La composition initiale reste disponible.",
    });
  },
});

export const current = internalQuery({
  args: ticket,
  handler: async (ctx, { id, step }) => reviewing(await ctx.db.get(id), step),
});

export const take = internalMutation({
  args: ticket,
  handler: async (ctx, { id, step }) => {
    const turn = await ctx.db.get(id);
    if (!reviewing(turn, step) || turn.running) return null;
    const provider = providerForModel(turn.settings.chatModel);
    const sealed = await sealedProviderKey(ctx, turn.ownerId, provider);
    if (provider === "trame") await reserve(ctx, turn, "chat");
    await ctx.db.patch(id, { running: true });
    return { turn, sealed, provider };
  },
});

export const finish = internalMutation({
  args: {
    ...ticket, plan: v.optional(v.string()), message: v.optional(v.string()), preferAfter: v.optional(v.boolean()),
    issues: v.optional(v.array(continuityIssue)),
    error: v.optional(v.string()), called: v.optional(v.boolean()), tokens: v.optional(v.number()), cost: v.optional(v.number()),
  },
  handler: async (ctx, { id, step, plan, message, issues, preferAfter, error, called, tokens, cost }) => {
    const turn = await ctx.db.get(id);
    if (turn?.step !== step) return;
    if (turn.status === "dismissed" || turn.status === "applied") return await settle(ctx, turn, cost);
    if (!reviewing(turn, step)) return;
    await settle(ctx, turn, cost);
    if (called) await invalidateOpenRouterBalance(ctx, turn.ownerId, turn.settings.chatModel);
    const d = turn.direction;
    const comparing = d.stage === "comparing";
    const included = providerForModel(turn.settings.chatModel) === "trame";
    const previous = turn.costs?.chat;
    const chat = included ? previous ?? "included" as const : {
      amount: (typeof previous === "object" ? previous.amount : 0) + (cost ?? 0),
      known: (typeof previous !== "object" || previous.known) && (!called || cost !== undefined),
    };
    const operations = [...(turn.operations ?? [])];
    const current = operations[operations.length - 1];
    if (current?.status === "running") {
      current.status = error ? "review" : "done";
      current.durationMs = Date.now() - current.startedAt;
      if (called) current.cost = attemptCharge(turn.settings.chatModel, cost);
      current.detail = error ? "Analyse indisponible" : comparing
        ? preferAfter ? "Version ajustée recommandée" : "Version initiale recommandée"
        : plan ? "Ajustements proposés" : "Composition conservée";
    }
    await ctx.db.patch(id, {
      operations, running: false,
      calls: (turn.calls ?? 0) + Number(!!called), tokens: (turn.tokens ?? 0) + (tokens ?? 0),
      spent: turn.spent + (included ? 0 : cost ?? 0), costKnown: turn.costKnown && (included || !called || cost !== undefined),
      costs: { chat, images: turn.costs?.images ?? [] },
      direction: error ? { ...d, stage: "failed", error } : comparing
        ? { ...d, stage: "complete", verdict: message, preferAfter }
        : { ...d, stage: issues?.length ? "review" : plan ? "proposed" : "complete",
            critique: message, issues: issues?.length ? issues : undefined, plan },
    });
  },
});
