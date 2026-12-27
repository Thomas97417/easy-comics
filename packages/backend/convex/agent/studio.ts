import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { markNotificationRead } from "../comicNotifications";
import { comicText, requireComicUser } from "../comics/shared";
import { rateLimiter } from "../rateLimits";
import { activityLabels } from "../../agent/activity";
import { traceLocations } from "../../agent/activity-details";
import { chapterOverview } from "../../agent/narrative";
import { contextSchema, planSchema } from "../../agent/commands";
import { layerReferences } from "../../agent/references";
import { maxStoryGuideLength, maxVisualCards, storyGuideName } from "../../agent/cards";
import { checkModelSelection, imageEstimate } from "../billing/quota";
import { maxConversationTitle, modelProviders, optionsSchema, providerForModel } from "../../agent/models";
import { storyboardLayers } from "../../agent/storyboard";
import { findThread, historyFor, identity, isUuid, owned, threadFor, threadsFor } from "./access";
import { cardLibrary, conversationCards, writableLibrary } from "./cardLibrary";
import { saveGuide } from "./seriesGuide";
import { initialOptions } from "./credentials";
import { memoryFor } from "./memory";
import { messageImages, summarizeProposal } from "./review";
import { card, cardId, cardScope, conversationArgs, currentSettings, settings } from "./tables";

export const recentCompletions = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return null;
    const threads = await ctx.db.query("agentThreads")
      .withIndex("by_owner_and_completion", (q) => q.eq("ownerId", user._id).gt("completion.at", 0))
      .order("desc")
      .take(32);
    return {
      ownerId: user._id,
      items: threads.flatMap(({ completion, draftKey, conversationKey, title, archivedAt }) => completion && archivedAt === undefined ? [{
        id: completion.id,
        status: completion.status,
        unread: completion.unread,
        draftKey,
        conversationKey,
        title: title ?? "Conversation de l’atelier",
      }] : []),
    };
  },
});

function legacyPageId(context: string) {
  try {
    return contextSchema.shape.active.safeParse(JSON.parse(context).active).data;
  } catch {
    return undefined;
  }
}

// Une pause ou une proposition immédiate peut avoir une pastille dans l’atelier
// sans envoyer de notification au compte. Chaque reprise change l’étape.
function turnActivity(turn?: Doc<"agentTurns"> | null) {
  if (!turn) return {};
  // La proposition reste prête pendant que le Directeur vérifie les rendus.
  const stage = turn.status === "ready" ? turn.direction?.stage : undefined;
  if (stage === "looking" || stage === "comparing") return { directing: true };
  const status = turn.pauseRequested || stage === "paused" ? "paused"
    : stage === "failed" ? "failed" : turn.status;
  if (status === "paused" || status === "approval" || status === "ready" || status === "failed") {
    return { pending: { status, id: `${turn._id}:${turn.step}:${status}` } as const };
  }
  return {};
}

async function pendingIdWithoutCompletion(ctx: QueryCtx, thread: Doc<"agentThreads">) {
  if (thread.completion || thread.working || !thread.active) return;
  return turnActivity(await ctx.db.get(thread.active)).pending?.id;
}

export const conversations = query({
  args: { draftKey: v.string(), archived: v.optional(v.boolean()) },
  handler: async (ctx, { draftKey, archived = false }) => {
    const threads = await threadsFor(ctx, await identity(ctx, draftKey)).collect();
    const main = threads.find((thread) => thread.conversationKey === undefined);
    const additional = threads.filter((thread) => thread.conversationKey !== undefined);
    // Number before filtering to keep untitled threads stable. A missing main thread is still usable.
    const list = [main, ...additional].map((thread, index) => ({ thread, index }))
      .filter(({ thread }) => (thread?.archivedAt !== undefined) === archived);
    const selected = list.find(({ thread }) => thread?.lastSelected) ?? list[0];
    return Promise.all(list.map(async (entry) => {
      const { thread, index } = entry;
      const turn = !archived && thread?.active && !thread.working ? await ctx.db.get(thread.active) : undefined;
      const { directing, pending } = turnActivity(turn);
      // Older threads did not store their page. Only read their last turn until the next message.
      const legacy = thread && thread.pageId === undefined && (thread.title || thread.active)
        ? turn ?? await historyFor(ctx, thread).first() : undefined;
      return {
        conversationKey: thread?.conversationKey,
        providers: thread && modelProviders(thread.settings),
        implicit: !thread,
        lastSelected: !archived && entry === selected,
        archivedAt: thread?.archivedAt,
        title: thread?.title ?? `Conversation ${index + 1}`,
        pageId: legacy ? legacyPageId(legacy.context) : thread?.pageId,
        updatedAt: Math.max(thread?.lastMessageAt ?? legacy?._creationTime ?? thread?._creationTime ?? 0,
          thread?.completion?.at ?? 0),
        working: directing || (thread?.working ?? (turn?.status === "planning" || turn?.status === "drawing")),
        // Reading the notification does not resolve a pending decision.
        pendingStatus: pending?.status,
        completion: thread?.completion ?? (pending && { ...pending, unread: thread?.readPendingId !== pending.id }),
        proposal: turn ? summarizeProposal(turn) : undefined,
      };
    }));
  },
});

export const selectConversation = mutation({
  args: conversationArgs,
  handler: async (ctx, { draftKey, conversationKey }) => {
    const scope = await identity(ctx, draftKey);
    const previous = await ctx.db.query("agentThreads")
      .withIndex("by_selection", (q) =>
        q.eq("ownerId", scope.ownerId).eq("draftKey", draftKey).eq("lastSelected", true),
      )
      .unique();
    const next = await findThread(ctx, { ...scope, conversationKey });
    if (!next && conversationKey !== undefined) throw new ConvexError("Conversation introuvable.");
    if (next?.archivedAt !== undefined) throw new ConvexError("Cette conversation est archivée.");
    if (previous?.conversationKey === conversationKey) return;
    if (next && conversationKey !== undefined) await ctx.db.patch(next._id, { lastSelected: true });
    if (previous) await ctx.db.patch(previous._id, { lastSelected: undefined });
  },
});

export const setConversationArchived = mutation({
  args: { ...conversationArgs, archived: v.boolean() },
  handler: async (ctx, { draftKey, conversationKey, archived }) => {
    const scope = { ...(await identity(ctx, draftKey)), conversationKey };
    const thread = archived ? await threadFor(ctx, scope) : await findThread(ctx, scope);
    if (!thread) throw new ConvexError("Conversation introuvable.");
    if ((thread.archivedAt !== undefined) === archived) return;
    await rateLimiter.limit(ctx, "agentEdit", { key: scope.ownerId, throws: true });
    if (archived) await markNotificationRead(ctx, scope.ownerId, thread.completion?.notificationId);
    await ctx.db.patch(thread._id, {
      archivedAt: archived ? Date.now() : undefined,
      lastSelected: undefined,
      completion: thread.completion && { ...thread.completion, unread: false },
      readPendingId: archived ? undefined : await pendingIdWithoutCompletion(ctx, thread),
    });
  },
});

function conversationTitle(value: string) {
  return comicText(value.replace(/\s+/g, " "), maxConversationTitle, "Le titre", true);
}

export const renameConversation = mutation({
  args: { ...conversationArgs, title: v.string() },
  handler: async (ctx, { draftKey, conversationKey, title }) => {
    const thread = await threadFor(ctx, { ...(await identity(ctx, draftKey)), conversationKey });
    await rateLimiter.limit(ctx, "agentEdit", { key: thread.ownerId, throws: true });
    await ctx.db.patch(thread._id, { title: conversationTitle(title), pendingTitleFor: undefined });
  },
});

export const createConversation = mutation({
  args: {
    draftKey: v.string(), conversationKey: v.string(), title: v.optional(v.string()),
    pageId: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, { draftKey, conversationKey, title, pageId }) => {
    const scope = { ...(await identity(ctx, draftKey)), conversationKey };
    if (!isUuid(conversationKey)) throw new ConvexError("Conversation invalide.");
    if (await findThread(ctx, scope)) return;
    if (pageId != null && !contextSchema.shape.active.safeParse(pageId).success) throw new ConvexError("Page invalide.");
    await rateLimiter.limit(ctx, "agentEdit", { key: scope.ownerId, throws: true });
    await ctx.db.insert("agentThreads", {
      ...scope, pageId, title: title === undefined ? undefined : conversationTitle(title),
      settings: await initialOptions(ctx, scope.ownerId), disabledCardIds: [],
    });
  },
});

export const markCompletionRead = mutation({
  args: { ...conversationArgs, completionId: v.string() },
  handler: async (ctx, { draftKey, conversationKey, completionId }) => {
    const thread = await findThread(ctx, { ...(await identity(ctx, draftKey)), conversationKey });
    if (!thread || thread.archivedAt !== undefined) return;
    if (thread.completion?.id === completionId && thread.completion.unread) {
      await ctx.db.patch(thread._id, { completion: { ...thread.completion, unread: false } });
      await markNotificationRead(ctx, thread.ownerId, thread.completion.notificationId);
    } else if (thread.readPendingId !== completionId && await pendingIdWithoutCompletion(ctx, thread) === completionId) {
      await ctx.db.patch(thread._id, { readPendingId: completionId });
    }
  },
});

export const get = query({
  args: { ...conversationArgs, ...cardScope },
  handler: async (ctx, { draftKey, conversationKey, seriesId }) => {
    const scope = await identity(ctx, draftKey);
    const [thread, { cards, series, pending, incoming }, memory] = await Promise.all([
      findThread(ctx, { ...scope, conversationKey }),
      cardLibrary(ctx, scope, seriesId),
      memoryFor(ctx, scope),
    ]);
    return {
      settings: thread ? optionsSchema.parse(currentSettings(thread.settings)) : await initialOptions(ctx, scope.ownerId),
      supportsPageSettings: true,
      supportsBubbleSettings: true,
      supportsChapterMemory: true,
      supportsStoryPlan: true,
      supportsStoryPlanSettings: true,
      cards: conversationCards(cards, thread),
      series: series ? { id: series._id, title: series.title } : undefined,
      pendingCard: incoming[0]?._id ?? pending[0]?._id,
      memory: memory?.pages ?? [],
      active: thread?.active,
      archived: thread?.archivedAt !== undefined,
    };
  },
});

// Read the card as sent, even if it has since been edited in the library.
export const traceCard = query({
  args: { id: v.id("agentTurns"), index: v.number() },
  handler: async (ctx, { id, index }) => {
    const user = await requireComicUser(ctx);
    const turn = await ctx.db.get(id);
    if (!turn || turn.ownerId !== user._id || !Number.isInteger(index)) return null;
    if (turn.storyGuide && index === turn.cards.length)
      return { kind: "story" as const, name: storyGuideName, description: turn.storyGuide };
    return turn.cards[index] ?? null;
  },
});

export const attempts = query({
  args: { id: v.id("agentTurns"), image: v.number(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { id, image, paginationOpts }) => {
    const user = await requireComicUser(ctx);
    const turn = await ctx.db.get(id);
    if (!turn || turn.ownerId !== user._id) throw new ConvexError("Demande introuvable.");
    const result = await ctx.db.query("agentAttempts").withIndex("by_draft", q =>
      q.eq("ownerId", turn.ownerId).eq("draftKey", turn.draftKey).eq("turnId", id).eq("image", image),
    ).paginate(paginationOpts);
    const context = !image ? contextSchema.safeParse(JSON.parse(turn.context)).data : undefined;
    return {
      ...result,
      page: result.page.map(({ number, model, error, planningUsage, operations, activity }) =>
        ({ number, model, error, planningUsage, operations, activity, locations: traceLocations(operations, context) })),
    };
  },
});

export const messages = query({
  args: { ...conversationArgs, paginationOpts: paginationOptsValidator },
  handler: async (ctx, { draftKey, conversationKey, paginationOpts }) => {
    const scope = { ...(await identity(ctx, draftKey)), conversationKey };
    const result = await historyFor(ctx, scope).paginate(paginationOpts);
    return {
      ...result,
      page: await Promise.all(result.page.map(async (turn) => {
        const pending = turn.status === "ready" || turn.status === "approval";
        const sourcePlan = turn.plan ? planSchema.safeParse(JSON.parse(turn.plan)).data : undefined;
        const existing = sourcePlan?.commands.some((c) => c.tool === "updatePage" ||
          c.tool === "editImage" || c.tool === "generateImage" || c.tool === "updateLayer" || c.tool === "cutPanel" ||
          c.tool === "moveLayer" || c.tool === "removeFromPanel" || c.tool === "transformGroup" ||
          c.tool === "ungroupLayers" || ("panelId" in c && c.panelId));
        const context = pending ? contextSchema.parse(JSON.parse(turn.context))
          : existing || turn.narrative?.length || turn.excluded?.length || turn.operations?.some(op => "focus" in op && op.focus)
            ? contextSchema.safeParse(JSON.parse(turn.context)).data : undefined;
        const original = context?.pages.find((page) =>
          page.id === context.active && sourcePlan?.commands.some((c) => c.pageId === page.id));
        const targets = new Set(sourcePlan?.commands.flatMap(layerReferences));
        const {
          _id,
          requestId,
          status,
          settings,
          text,
          annotations,
          attachments,
          referencePages,
          outputs,
          plan,
          partial,
          activity,
          operations,
          calls,
          tokens,
          error,
          spent,
          costKnown,
          imagePrice,
        } = turn;
        return {
          _id,
          requestId,
          status,
          settings: currentSettings(settings),
          text,
          annotations,
          attachments,
          messageImages: messageImages(turn, context),
          referencePages,
          outputs,
          plan,
          partial,
          activity: activity ?? (operations && activityLabels(operations)),
          operations,
          trace: {
            locations: traceLocations(operations, context),
            memoryPages: turn.narrative?.length,
            chapter: context && turn.narrative?.length ? chapterOverview(context, turn.narrative) : undefined,
            links: turn.links,
            cards: [
              ...turn.cards.map(({ kind, name }) => ({ kind, name })),
              ...(turn.storyGuide ? [{ kind: "story" as const, name: storyGuideName }] : []),
            ],
            revision: !!turn.revisionOf,
          },
          retries: turn.retries,
          planningUsage: turn.planningUsage,
          calls,
          tokens,
          // A saved failure may still point the user to the retired picker.
          error: error === "Choisissez Généraliste ou Illustrateur pour demander des images."
            ? "La proposition d’illustration a été interrompue. Réessayez la demande." : error,
          spent,
          costs: turn.costs,
          direction: turn.direction,
          directorStep: status === "ready" && turn.direction ? turn.step : undefined,
          replayedFrom: turn.replayedFrom,
          costKnown,
          imagePrice: providerForModel(settings.imageModel) === "trame" ? undefined : imagePrice,
          imageQuota: (status === "approval" || (status === "failed" && !!plan) || turn.direction?.stage === "review") &&
            providerForModel(settings.imageModel) === "trame"
            ? await imageEstimate(ctx, turn) : undefined,
          savedStages: turn.checkpoint?.stages,
          resumeStep: turn.checkpoint?.nextStep,
          pauseRequested: turn.pauseRequested,
          retryPages: status === "failed" && !plan && !turn.checkpoint && !turn.pauseRequested ? turn.narrative?.length : undefined,
          scope: pending && context ? { active: context.active, selection: context.selection } : { active: "", selection: [] },
          excluded: turn.excluded,
          sourceIds: status === "approval" ? turn.sources.map((s) => s.layerId) : undefined,
          // Keep the original frame geometry even if the live page is later rearranged.
          storyboardSource: original && context ? {
            ...original, layers: storyboardLayers(context.layers.filter((layer) =>
              targets.has(layer.id) || layer.kind === "group" || layer.kind === "image" || layer.kind === "panel")),
          } : undefined,
        };
      })),
    };
  },
});

export const configure = mutation({
  args: { ...conversationArgs, settings },
  handler: async (ctx, { draftKey, conversationKey, settings }) => {
    const thread = await threadFor(ctx, { ...(await identity(ctx, draftKey)), conversationKey });
    await rateLimiter.limit(ctx, "agentEdit", { key: thread.ownerId, throws: true });
    const next = optionsSchema.parse(settings);
    await checkModelSelection(ctx, thread.ownerId, thread.settings, next);
    await ctx.db.patch(thread._id, { settings: next });
  },
});

// Older local chapters have no server-side project until their first save.
export const syncSeriesCards = mutation({
  args: { draftKey: v.string(), seriesId: v.string() },
  handler: async (ctx, { draftKey, seriesId }) => {
    const scope = await identity(ctx, draftKey);
    await rateLimiter.limit(ctx, "agentEdit", { key: scope.ownerId, throws: true });
    await writableLibrary(ctx, scope, seriesId);
  },
});

export const saveCard = mutation({
  args: { ...cardScope, id: v.optional(cardId), ...card, previousText: v.optional(v.string()) },
  handler: async (ctx, { draftKey, seriesId, id, name, description, kind, image, previousText }) => {
    const scope = await identity(ctx, draftKey);
    await rateLimiter.limit(ctx, "agentEdit", { key: scope.ownerId, throws: true });
    const story = kind === "story";
    if (story && image) throw new ConvexError("La fiche Histoire et univers accepte uniquement du texte.");
    const { cards, series, guide } = await writableLibrary(ctx, scope, seriesId);
    const current = cards.find((item) => item._id === id);
    if (id) {
      if (!current) throw new ConvexError("Référence introuvable.");
      if ((current.kind === "story") !== story) throw new ConvexError("Type de fiche incompatible.");
    } else if (story) {
      if (cards.some((item) => item.kind === "story"))
        throw new ConvexError("La fiche Histoire et univers existe déjà.");
    } else if (cards.filter((item) => item.kind !== "story").length >= maxVisualCards) {
      throw new ConvexError("Limite de huit fiches de personnages et de styles.");
    }
    if (story && series) {
      if (!description.trim()) throw new ConvexError("Renseignez le texte de la fiche.");
      return saveGuide(ctx, series, guide, description, previousText);
    }
    const keepImage = image && current?.image === image;
    if (image && !keepImage) await owned(ctx, scope, image);
    const data = {
      ownerId: scope.ownerId, seriesId: series?._id ?? null,
      draftKey: current && (!image || keepImage) ? current.draftKey : draftKey,
      kind,
      name: story ? storyGuideName : comicText(name, 80, "Le nom", true),
      description: story ? comicText(description, maxStoryGuideLength, "Le texte", true)
        : comicText(description, 1500, "La description"),
      image,
    };
    if (!id) await ctx.db.insert("agentCards", data);
    else {
      const cardId = ctx.db.normalizeId("agentCards", id);
      if (!cardId) throw new ConvexError("Référence introuvable.");
      await ctx.db.patch(cardId, data);
    }
  },
});

export const setCardEnabled = mutation({
  args: { ...conversationArgs, ...cardScope, id: cardId, enabled: v.boolean() },
  handler: async (ctx, { draftKey, conversationKey, seriesId, id, enabled }) => {
    const scope = { ...(await identity(ctx, draftKey)), conversationKey };
    const { cards } = await writableLibrary(ctx, scope, seriesId);
    if (!cards.some((card) => card._id === id)) throw new ConvexError("Référence introuvable.");
    const thread = await threadFor(ctx, scope);
    if (thread.archivedAt !== undefined) throw new ConvexError("Cette conversation est archivée.");
    await rateLimiter.limit(ctx, "agentEdit", { key: scope.ownerId, throws: true });
    const disabledCardIds = conversationCards(cards, thread)
      .filter((card) => card._id === id ? !enabled : !card.enabled)
      .map((card) => card._id);
    await ctx.db.patch(thread._id, { disabledCardIds });
  },
});

export const removeCard = mutation({
  args: { ...cardScope, id: cardId, previousText: v.optional(v.string()) },
  handler: async (ctx, { draftKey, seriesId, id, previousText }) => {
    const { cards, series, guide } = await writableLibrary(ctx, await identity(ctx, draftKey), seriesId);
    const current = cards.find((item) => item._id === id);
    if (!current) throw new ConvexError("Référence introuvable.");
    if (series && current.kind === "story") return saveGuide(ctx, series, guide, "", previousText);
    await ctx.db.delete(id);
  },
});
