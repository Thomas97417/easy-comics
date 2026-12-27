import { ConvexError, v, type Infer } from "convex/values";
import { canDirect } from "../../agent/direction";
import { attemptCharge } from "../../agent/costs";
import { contextSchema, isImageCommand, planSchema } from "../../agent/commands";
import { closeOperations } from "../../agent/activity";
import { optionsSchema, providerForModel } from "../../agent/models";
import { validatePlan } from "../../agent/validate";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, mutation, type MutationCtx } from "../_generated/server";
import { reserve, settle } from "../billing/quota";
import { markNotificationRead } from "../comicNotifications";
import { rateLimiter } from "../rateLimits";
import { activeFor, annotatedTurn, identity, threadFor } from "./access";
import { invalidateOpenRouterBalance, requireProvider, sealedProviderKey } from "./credentials";
import { continuityIssue, conversationArgs, currentSettings, directorCheckpoint, directorRenders } from "./tables";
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

type Direction = NonNullable<Turn["direction"]>;
const render = v.object(directorRenders);
type RenderInput = Infer<typeof render>;
const request = {
  id: ticket.id, compare: v.boolean(), fingerprint: v.string(), afterFingerprint: v.optional(v.string()),
  ...directorRenders,
};

// Claim a new ticket, record the operation and schedule its watchdog atomically.
// References are signed anew by each worker. No URL is part of the checkpoint.
async function enqueue(
  ctx: MutationCtx, turn: Turn, direction: Direction, input: RenderInput,
) {
  const id = turn._id;
  const step = turn.step + 1;
  const compare = direction.stage === "comparing";
  const pages = input.renders.length / (compare ? 2 : 1);
  await ctx.db.patch(id, {
    step, direction, running: false, directorCalling: undefined, pauseRequested: undefined,
    operations: [...(turn.operations ?? []), {
      tool: compare ? "compareComposition" : "directComposition", status: "running", startedAt: Date.now(),
      model: direction.model ?? turn.settings.chatModel,
      target: pages === 1 ? "1 page" : pages + " pages",
    }],
  });
  await ctx.scheduler.runAfter(0, internal.agent.directorWorker.run, { id, step, ...input });
  await ctx.scheduler.runAfter(300_000, internal.agent.director.finish, {
    id, step, error: "Délai dépassé. Vérifiez votre consommation avant de reprendre l’analyse.",
  });
}

const digest = /^[a-f0-9]{64}$/;
async function start(
  ctx: MutationCtx, turn: Turn, { compare, fingerprint, afterFingerprint, renders, geometry, warnings }: RenderInput & {
    compare: boolean; fingerprint: string; afterFingerprint?: string;
  }, model?: string,
) {
  if (!turn.settings.director || turn.status !== "ready" || !turn.plan || turn.running)
    throw new ConvexError("Composition indisponible.");
  const d = turn.direction;
  if ((d?.fingerprint && d.fingerprint !== fingerprint) || (d?.afterFingerprint && d.afterFingerprint !== afterFingerprint))
    throw new ConvexError("La planche a changé depuis l’analyse. Vérifiez la composition initiale.");
  const plan = planSchema.parse(JSON.parse(turn.plan));
  const pages = new Set(plan.commands.map(c => c.pageId));
  if (!canDirect(plan) || renders.length !== pages.size * (compare ? 2 : 1) ||
    !digest.test(fingerprint) || (afterFingerprint !== undefined && (!compare || !digest.test(afterFingerprint))) ||
    geometry.length > 60000) throw new ConvexError("Aperçu invalide.");
  for (const file of renders) {
    const row = await ctx.db.get(file);
    if (!row?.pending || row.ownerId !== turn.ownerId || row.draftKey !== turn.draftKey)
      throw new ConvexError("Aperçu expiré.");
  }
  const selected = model === undefined ? d?.model : optionsSchema.shape.chatModel.parse(model);
  const direction: Direction = {
    ...d, stage: compare ? "comparing" : "looking", fingerprint, afterFingerprint, model: selected, error: undefined,
    comparisonWarnings: compare && (warnings || d?.comparisonWarnings) ? true : undefined,
  };
  try {
    await requireProvider(ctx, turn.ownerId, selected ?? turn.settings.chatModel, "chat");
  } catch (error) {
    if (!(error instanceof ConvexError) || d?.stage === "paused" || d?.stage === "failed") throw error;
    await interrupt(ctx, { ...turn, direction }, String(error.data));
    return;
  }
  await enqueue(ctx, turn, direction, { renders, geometry, warnings: warnings || !!direction.comparisonWarnings });
}

// Automatic rendering can only start a new phase, never retry a failed payment.
export const begin = mutation({
  args: request,
  handler: async (ctx, { id, ...input }): Promise<void> => {
    const { turn } = await activeFor(ctx, id);
    if (input.compare ? turn.direction?.stage !== "proposed" : !!turn.direction) return;
    await start(ctx, turn, input);
  },
});

export const resume = mutation({
  args: { ...request, step: ticket.step, model: v.optional(v.string()) },
  handler: async (ctx, { id, step, model, ...input }): Promise<void> => {
    const { turn } = await activeFor(ctx, id);
    const d = turn.direction;
    if (turn.step !== step || !d || (d.stage !== "failed" && d.stage !== "paused") || input.compare !== !!d.plan)
      throw new ConvexError("Cette étape n’est plus en attente.");
    await rateLimiter.limit(ctx, "agentRequest", { key: turn.ownerId, throws: true });
    await start(ctx, turn, input, model);
  },
});

async function interrupt(ctx: MutationCtx, turn: Turn, error?: string) {
  await ctx.db.patch(turn._id, {
    direction: { ...turn.direction, stage: error ? "failed" : "paused", error },
    running: false, directorCalling: undefined, pauseRequested: undefined,
    operations: closeOperations(turn.operations, "interrupted"),
  });
}

export const pause = mutation({
  args: { id: ticket.id },
  handler: async (ctx, { id }) => {
    const { turn } = await activeFor(ctx, id);
    if (turn.status !== "ready" || !turn.settings.director || !turn.plan || turn.pauseRequested) return;
    const stage = turn.direction?.stage;
    if (stage && stage !== "looking" && stage !== "comparing" && stage !== "proposed") return;
    if (!stage && !canDirect(planSchema.parse(JSON.parse(turn.plan)))) return;
    if (turn.directorCalling) await ctx.db.patch(id, { pauseRequested: true });
    else await interrupt(ctx, turn);
  },
});

export const take = internalMutation({
  args: ticket,
  handler: async (ctx, { id, step }) => {
    const turn = await ctx.db.get(id);
    if (!reviewing(turn, step) || turn.running) return null;
    const chatModel = turn.direction.model ?? turn.settings.chatModel;
    const provider = providerForModel(chatModel);
    const sealed = await sealedProviderKey(ctx, turn.ownerId, provider);
    await ctx.db.patch(id, { running: true });
    return { turn: { ...turn, settings: { ...turn.settings, chatModel } }, sealed, provider };
  },
});

// Reserve only once, immediately before sending the request. A pause while
// generating URLs must neither consume quota nor leave a call in flight.
export const admit = internalMutation({
  args: ticket,
  handler: async (ctx, { id, step }): Promise<boolean> => {
    const turn = await ctx.db.get(id);
    if (!reviewing(turn, step) || !turn.running || turn.directorCalling) return false;
    const chatModel = turn.direction.model ?? turn.settings.chatModel;
    if (providerForModel(chatModel) === "trame") {
      try {
        await reserve(ctx, { ...turn, settings: { ...turn.settings, chatModel } }, "chat");
      } catch (error) {
        if (!(error instanceof ConvexError)) throw error;
        await interrupt(ctx, turn, String(error.data));
        return false;
      }
    }
    await ctx.db.patch(id, { directorCalling: true });
    return true;
  },
});

export const finish = internalMutation({
  args: {
    ...ticket, plan: v.optional(v.string()), message: v.optional(v.string()), preferAfter: v.optional(v.boolean()),
    issues: v.optional(v.array(continuityIssue)), next: v.optional(v.object({ checkpoint: directorCheckpoint, input: render })),
    error: v.optional(v.string()), tokens: v.optional(v.number()), cost: v.optional(v.number()),
  },
  handler: async (ctx, { id, step, plan, message, issues, preferAfter, next, error, tokens, cost }): Promise<void> => {
    const turn = await ctx.db.get(id);
    if (turn?.step !== step) return;
    if (turn.status === "dismissed" || turn.status === "applied") return await settle(ctx, turn, cost);
    if (!reviewing(turn, step) || (!error && !turn.directorCalling)) return;
    await settle(ctx, turn, cost);
    const d = turn.direction;
    const called = !!turn.directorCalling;
    const model = d.model ?? turn.settings.chatModel;
    if (called) await invalidateOpenRouterBalance(ctx, turn.ownerId, model);
    const comparing = d.stage === "comparing";
    const included = providerForModel(model) === "trame";
    const previous = turn.costs?.chat;
    const chat = included ? previous ?? "included" as const : {
      amount: (typeof previous === "object" ? previous.amount : 0) + (cost ?? 0),
      known: (typeof previous !== "object" || previous.known) && (!called || cost !== undefined),
    };
    const operations = [...(turn.operations ?? [])];
    const current = operations[operations.length - 1];
    if (current?.status === "running") {
      current.status = error ? "interrupted" : "done";
      current.durationMs = Date.now() - current.startedAt;
      if (called) current.cost = attemptCharge(model, cost);
      current.detail = error ? "Analyse interrompue" : next ? "Étape vérifiée et sauvegardée" : comparing
        ? preferAfter ? "Version ajustée recommandée" : "Version initiale recommandée"
        : plan ? "Ajustements proposés" : "Composition conservée";
    }
    const savedStages = (d.savedStages ?? 0) + 1;
    const direction: Direction = error ? { ...d, stage: "failed", error }
      : next ? { ...d, savedStages, stage: turn.pauseRequested ? "paused" : d.stage }
      : comparing ? { ...d, savedStages, stage: "complete", verdict: message, preferAfter }
      : { ...d, savedStages, stage: issues?.length ? "review" : plan ? turn.pauseRequested ? "paused" : "proposed" : "complete",
          critique: message, issues: issues?.length ? issues : undefined, plan };
    await ctx.db.patch(id, {
      operations, direction, running: false, directorCalling: undefined, pauseRequested: undefined,
      directorCheckpoint: error ? turn.directorCheckpoint : next?.checkpoint,
      ...(turn.pauseRequested && direction.stage === "complete" && { settings: { ...turn.settings, direct: false } }),
      calls: (turn.calls ?? 0) + Number(called), tokens: (turn.tokens ?? 0) + (tokens ?? 0),
      spent: turn.spent + (included ? 0 : cost ?? 0), costKnown: turn.costKnown && (included || !called || cost !== undefined),
      costs: { chat, images: turn.costs?.images ?? [] },
    });
    if (next && !error && !turn.pauseRequested) {
      await enqueue(ctx, { ...turn, operations }, direction, next.input);
    }
  },
});
