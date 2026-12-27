import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import { mutation, type MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { markNotificationRead } from "../comicNotifications";
import { comicText } from "../comics/shared";
import { rateLimiter } from "../rateLimits";
import { closeOperations, closePlanning, retainedOperations } from "../../agent/activity";
import {
  annotation, annotationSources, isImageSource, matchesIllustration, maxAnnotatedPlans, maxAnnotationImages,
  maxRequestLength, requestLength, validateAnnotations, validateStudioAnnotations,
} from "../../agent/annotations";
import { contextSchema, maxAgentAttachments, planSchema, type AgentPlan } from "../../agent/commands";
import { chatCosts } from "../../agent/costs";
import { canSelectAfter, correctedImages } from "../../agent/retouch";
import { maxConversationTitle, optionsSchema } from "../../agent/models";
import { revisePlan, validatePlan } from "../../agent/validate";
import { activeFor, annotatedTurn, identity, owned, threadFor } from "./access";
import { conversationCards, writableLibrary } from "./cardLibrary";
import { maxVisualCards } from "../../agent/cards";
import { requireProvider } from "./credentials";
import { snapshotNarrative } from "./memory";
import { retouchSources, reviewedPlan } from "./review";
import { appliedLinks, cardId, cardScope, conversationArgs, currentSettings, narrativeInput, references, settings, storyInput } from "./tables";
import { discardBoards, storeBoards } from "./storyWorkspace";

const planChanges = v.array(v.object({ index: v.number(), value: v.string() }));

export async function schedule(ctx: MutationCtx, id: Id<"agentTurns">, step: number) {
  await ctx.scheduler.runAfter(0, internal.agent.worker.run, { id, step });
  // One watchdog per ticket, including each new planning call. Never replay a paid call.
  await ctx.scheduler.runAfter(300_000, internal.agent.steps.fail, {
    id,
    step,
    error: "Délai dépassé. Vérifiez votre consommation avant de reprendre.",
  });
}

export const send = mutation({
  args: {
    ...conversationArgs,
    ...cardScope,
    requestId: v.string(),
    text: v.string(),
    initialSettings: v.optional(settings),
    initialDisabledCardIds: v.optional(v.array(cardId)),
    expectedModels: v.optional(v.object({ chatModel: v.string(), imageModel: v.string(), director: v.optional(v.boolean()) })),
    expectedCardIds: v.optional(v.array(cardId)),
    context: v.string(),
    workspace: v.optional(storyInput),
    narrative: v.optional(v.array(narrativeInput)),
    revisionOf: v.optional(v.id("agentTurns")),
    annotations: v.optional(v.array(annotation)),
    changes: v.optional(planChanges),
    ...references,
  },
  handler: async (
    ctx,
    {
      draftKey, seriesId, conversationKey, requestId, text, context, workspace, narrative, attachments, referencePages, sources,
      revisionOf, annotations, annotationImages, changes, expectedModels, expectedCardIds, initialSettings, initialDisabledCardIds,
    },
  ): Promise<Id<"agentTurns">> => {
    const scope = { ...(await identity(ctx, draftKey)), conversationKey };
    const prior = await ctx.db
      .query("agentTurns")
      .withIndex("by_request", (q) =>
        q.eq("ownerId", scope.ownerId).eq("draftKey", draftKey)
          .eq("conversationKey", conversationKey).eq("requestId", requestId),
      )
      .unique();
    if (prior) return prior._id;
    await rateLimiter.limit(ctx, "agentRequest", { key: scope.ownerId, throws: true });
    // The first message and its thread commit together, including any settings chosen in the composer.
    const { cards: projectCards, series } = await writableLibrary(ctx, scope, seriesId);
    if (initialDisabledCardIds && (!initialSettings || initialDisabledCardIds.length > projectCards.length ||
        new Set(initialDisabledCardIds).size !== initialDisabledCardIds.length ||
        initialDisabledCardIds.some((id) => !projectCards.some((card) => card._id === id)))) {
      throw new ConvexError("Sélection de fiches invalide.");
    }
    const thread = await threadFor(ctx, scope, initialSettings, initialDisabledCardIds);
    if (thread.archivedAt !== undefined) throw new ConvexError("Restaurez la conversation avant d’envoyer un message.");
    if (thread.active !== revisionOf) throw new ConvexError("La demande en cours a changé.");
    if (requestLength(text, annotations) > maxRequestLength)
      throw new ConvexError("Le message et ses annotations dépassent 6 000 caractères.");
    const notes = annotations?.filter((note) => !note.studio) ?? [];
    const studioNotes = annotations?.filter((note) => note.studio) ?? [];
    if (!revisionOf && (notes.some((note) => !note.sourceTurnId) || changes?.length))
      throw new ConvexError("Aucun découpage à réviser.");
    const revisionNotes = notes.filter((note) => !note.sourceTurnId || note.sourceTurnId === revisionOf);
    if (revisionOf && annotations?.length && !revisionNotes.length)
      throw new ConvexError("Terminez la proposition en cours avant d’envoyer vos annotations.");
    const sourcesOfNotes = annotationSources(notes);
    if (sourcesOfNotes.size > maxAnnotatedPlans)
      throw new ConvexError("Limitez les annotations à quatre découpages par message.");
    const storyboards = new Map<Id<"agentTurns">, { plan: AgentPlan; outputs: Id<"agentFiles">[] }>();
    for (const sourceId of sourcesOfNotes) {
      if (sourceId === revisionOf) continue;
      const source = await annotatedTurn(ctx, scope, sourceId);
      if (!source?.plan) throw new ConvexError("Découpage de référence introuvable.");
      const plan = planSchema.parse(JSON.parse(source.plan));
      validateAnnotations(plan, notes.filter((note) => note.sourceTurnId === sourceId));
      storyboards.set(sourceId, { plan, outputs: source.outputs });
    }
    if (revisionOf) {
      const previous = await ctx.db.get(revisionOf);
      const preview = previous?.status === "ready" && revisionNotes.length > 0 && !changes?.length;
      if (!previous?.plan || (previous.status !== "approval" && !preview))
        throw new ConvexError("Découpage déjà validé.");
      const plan = planSchema.parse(JSON.parse(previous.plan));
      validateAnnotations(plan, revisionNotes);
      storyboards.set(revisionOf, { plan, outputs: previous.outputs });
      const revised = changes?.length
        ? validatePlan(revisePlan(plan, changes), contextSchema.parse(JSON.parse(previous.context)))
        : undefined;
      if (!attachments.length) {
        attachments = previous.attachments;
        referencePages = previous.referencePages;
      }
      await ctx.db.patch(revisionOf, {
        status: "dismissed",
        ...(revised && { plan: JSON.stringify(revised.plan) }),
      });
      await markNotificationRead(ctx, thread.ownerId, thread.completion?.notificationId);
    }
    if (expectedModels && (!!thread.settings.director !== !!expectedModels.director ||
        thread.settings.chatModel !== expectedModels.chatModel ||
        thread.settings.imageModel !== expectedModels.imageModel))
      throw new ConvexError("Les modèles de la conversation ont changé. Vérifiez-les avant de renvoyer.");
    await requireProvider(ctx, scope.ownerId, thread.settings.chatModel, "chat");
    if (
      context.length > 100_000 ||
      requestId.length > 64 ||
      !requestId ||
      attachments.length > maxAgentAttachments ||
      (referencePages?.length ?? 0) > attachments.length ||
      sources.length + (annotationImages?.length ?? 0) > maxAnnotationImages
    )
      throw new ConvexError("Demande trop volumineuse.");
    const pageFiles = referencePages?.map(({ file }) => file) ?? [];
    if (new Set(pageFiles).size !== pageFiles.length || pageFiles.some((file) => !attachments.includes(file)))
      throw new ConvexError("Les pages de référence doivent être jointes à la demande.");
    const data = contextSchema.parse(JSON.parse(context));
    // Older clients could attach private series notes along with the recap.
    // The conversation switch is now the sole source of this context.
    delete data.seriesNotes;
    if (!narrative || thread.settings.includeMemory === false) delete data.memoryScope;
    if (thread.settings.includeStoryPlan === false) delete data.storyPlan;
    validateStudioAnnotations(data, studioNotes);
    if (sources.some(({ layerId }) => !isImageSource(data, studioNotes, layerId))) {
      throw new ConvexError("Cette image ne correspond pas à un calque annoté.");
    }
    for (const { index, file } of annotationImages ?? []) {
      const note = annotations?.[index];
      if (!note || !Number.isInteger(index)) throw new ConvexError("Annotation introuvable.");
      if (note.studio) {
        if (note.pageId === data.active) throw new ConvexError("Utilisez le calque annoté de la planche active.");
      } else {
        const source = note.sourceTurnId && storyboards.get(note.sourceTurnId);
        if (!source || !matchesIllustration(source.plan, note, source.outputs.indexOf(file)))
          throw new ConvexError("Illustration du découpage introuvable.");
      }
    }
    const files = [...attachments, ...sources.map((s) => s.file), ...(annotationImages ?? []).map((s) => s.file)];
    await Promise.all(files.map((file) => owned(ctx, scope, file)));
    // Both planning and illustration must use the same selection, even after a later toggle.
    const activeCards = conversationCards(projectCards, thread).filter((card) => card.enabled);
    if (expectedCardIds && (activeCards.length !== expectedCardIds.length ||
        activeCards.some((card) => !expectedCardIds.includes(card._id)))) {
      throw new ConvexError("Les fiches actives ont changé. Vérifiez les références avant de renvoyer.");
    }
    // Future plot points guide the planner only. Never append them to every drawing prompt.
    const guide = activeCards.find((card) => card.kind === "story");
    const storyGuide = guide?.description;
    const visual = activeCards.flatMap(({ _id, kind, name, description, image, draftKey: origin }) =>
      kind === "story" ? [] : [{ _id, kind, name, description, image,
        imageDraftKey: image && origin !== draftKey ? origin : undefined }]);
    const cards = visual.map(({ _id, ...card }) => card);
    if (cards.length > maxVisualCards)
      throw new ConvexError("Choisissez au maximum huit fiches de personnages et de styles dans Références.");
    const request = comicText(text, maxRequestLength, "La demande", !annotations?.length)
      || (studioNotes.length && !revisionOf
        ? "Tiens compte de mes annotations dans l’atelier."
        : "Révise le découpage en tenant compte de mes annotations.");
    const id = await ctx.db.insert("agentTurns", {
      ...scope,
      requestId,
      settings: currentSettings(thread.settings),
      text: request,
      annotations,
      annotationImages,
      revisionOf,
      context: JSON.stringify(data),
      narrative: narrative && thread.settings.includeMemory !== false
        ? await snapshotNarrative(ctx, scope, data, narrative)
        : undefined,
      attachments,
      referencePages: referencePages?.map(({ file, name }) => ({
        file,
        name: comicText(name, 200, "Le nom de la page", true),
      })),
      sources,
      cards,
      storyGuide,
      workspace: workspace && {
        seriesId: series?._id,
        cardIds: [...visual.map(c => c._id), ...(guide ? [guide._id] : [])],
        ...(thread.settings.includeStoryPlan !== false && await storeBoards(ctx, scope, workspace)),
      },
      status: "planning",
      outputs: [],
      step: 0,
      running: false,
      spent: 0,
      costKnown: true,
    });
    const title = [...request.replace(/\s+/g, " ")];
    await ctx.db.patch(thread._id, {
      active: id,
      working: true,
      pageId: thread.pageId === null ? null : data.active,
      lastMessageAt: Date.now(),
      pendingTitleFor: thread.title ? undefined : id,
      title: thread.title ?? (title.length > maxConversationTitle
        ? title.slice(0, maxConversationTitle - 1).join("").trimEnd() + "…" : title.join("")),
    });
    await schedule(ctx, id, 0);
    return id;
  },
});

export const approve = mutation({
  args: {
    id: v.id("agentTurns"), changes: planChanges, imageModel: v.optional(v.string()),
    director: v.optional(v.boolean()),
    excluded: v.optional(v.array(v.string())), sources: v.optional(references.sources),
  },
  handler: async (ctx, { id, changes, excluded = [], sources = [], imageModel, director }) => {
    const { thread, turn } = await activeFor(ctx, id);
    if (turn.status !== "approval" || !turn.plan) throw new ConvexError("Découpage déjà validé.");
    await rateLimiter.limit(ctx, "agentRequest", { key: turn.ownerId, throws: true });
    const checked = reviewedPlan(turn, excluded, changes);
    const inputs = await retouchSources(ctx, turn, checked.drawings, sources);
    // An empty snapshot also matters: a file supplied only at approval wasn't in the message.
    const approved = {
      messageSources: turn.messageSources ?? turn.sources, sources: inputs, plan: JSON.stringify(checked.plan),
      operations: retainedOperations(turn.operations, checked.indexes),
    };
    await markNotificationRead(ctx, thread.ownerId, thread.completion?.notificationId);
    if (!checked.drawings.length) {
      await ctx.db.patch(id, { ...approved, status: "ready", imagePrice: undefined });
      await ctx.db.patch(thread._id, { working: false, completion: undefined });
      return;
    }
    const settings = optionsSchema.parse({
      ...currentSettings(turn.settings), imageModel: imageModel ?? turn.settings.imageModel,
      ...(director !== undefined && { director }),
    });
    const imagePrice = settings.imageModel === turn.settings.imageModel ? turn.imagePrice : undefined;
    await requireProvider(ctx, turn.ownerId, settings.imageModel, "images", imagePrice, checked.drawings.length);
    await ctx.db.patch(id, {
      settings, imagePrice, ...approved, status: "drawing", step: turn.step + 1,
      costs: turn.costs ?? chatCosts(settings.chatModel, turn),
    });
    await ctx.db.patch(thread._id, { working: true });
    await schedule(ctx, id, turn.step + 1);
  },
});

export const resume = mutation({
  args: { id: v.id("agentTurns"), model: v.optional(v.string()) },
  handler: async (ctx, { id, model }) => {
    const { thread, turn } = await activeFor(ctx, id);
    if (turn.status !== "failed") throw new ConvexError("Demande déjà en cours.");
    const field = turn.plan ? "imageModel" : "chatModel";
    const settings = optionsSchema.parse({ ...currentSettings(turn.settings), [field]: model ?? turn.settings[field] });
    const imagePrice = settings.imageModel === turn.settings.imageModel ? turn.imagePrice : undefined;
    await requireProvider(ctx, turn.ownerId, settings[field], turn.plan ? "images" : "chat", imagePrice);
    await rateLimiter.limit(ctx, "agentRequest", { key: turn.ownerId, throws: true });
    const image = turn.plan ? turn.outputs.length + 1 : 0;
    const retries = [...(turn.retries ?? [])];
    while (retries.length <= image) retries.push(0);
    const number = ++retries[image];
    // Archive just the failed part, before replacing the model or starting another paid call.
    const failed = turn.operations?.filter(op => op.tool === "illustration" && op.image === image);
    await ctx.db.insert("agentAttempts", {
      ownerId: turn.ownerId, draftKey: turn.draftKey, turnId: id, image, number,
      model: turn.settings[field], error: turn.error,
      operations: image ? failed : turn.operations,
      activity: image ? undefined : turn.activity,
      planningUsage: image ? undefined : turn.planningUsage,
    });
    await ctx.db.patch(id, {
      status: turn.plan ? "drawing" : "planning",
      storyProposals: turn.plan || turn.checkpoint ? turn.storyProposals : undefined,
      retries, planningUsage: image ? turn.planningUsage : undefined,
      activity: turn.plan ? turn.activity : undefined,
      operations: image ? turn.operations?.filter(op => op.tool !== "illustration" || op.image !== image)
        : turn.checkpoint ? turn.operations?.slice(0, turn.checkpoint.operationCount) : undefined,
      settings, imagePrice, openRouterCompatibility: undefined,
      error: undefined, pauseRequested: undefined,
      step: turn.step + 1,
    });
    await ctx.db.patch(thread._id, { working: true });
    await schedule(ctx, id, turn.step + 1);
  },
});

export const finish = mutation({
  args: {
    id: v.id("agentTurns"), applied: v.boolean(), excluded: v.optional(v.array(v.string())),
    after: v.optional(v.boolean()), links: v.optional(appliedLinks),
  },
  handler: async (ctx, { id, applied, excluded, after, links }) => {
    const { thread, turn } = await activeFor(ctx, id);
    if (applied && turn.status !== "ready") throw new ConvexError("Résultat indisponible.");
    if (after && (!applied || !canSelectAfter(turn.direction)))
      throw new ConvexError("Comparaison indisponible.");
    const checked = applied && (links || excluded?.length) ? reviewedPlan(turn, excluded ?? [], [], links) : undefined;
    const rejected = checked?.excluded.length ? checked.excluded : undefined;
    if (!turn.plan) await discardBoards(ctx, turn);
    await ctx.db.patch(id, {
      links: applied ? links : undefined,
      status: applied ? "applied" : "dismissed", running: false, partial: undefined, excluded: rejected,
      checkpoint: undefined, pendingInput: undefined, pauseRequested: undefined,
      ...(!turn.plan && { workspace: undefined, storyProposals: undefined }),
      directorCheckpoint: undefined, directorCalling: undefined,
      ...(turn.direction && applied && {
        plan: after ? turn.direction.plan : turn.plan,
        ...(after && { outputs: correctedImages(turn) }),
        direction: { ...turn.direction, appliedAfter: !!after },
      }),
      operations: closeOperations(turn.operations, "interrupted"),
      planningUsage: closePlanning(turn.planningUsage),
    });
    await ctx.db.patch(thread._id, { active: undefined, working: false });
    await markNotificationRead(ctx, thread.ownerId, thread.completion?.notificationId);
  },
});
