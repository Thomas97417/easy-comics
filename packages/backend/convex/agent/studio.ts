import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, query } from "../_generated/server";
import { authComponent } from "../auth";
import { markNotificationRead } from "../comicNotifications";
import { comicText } from "../comics/shared";
import { rateLimiter } from "../rateLimits";
import { activityLabels } from "../../agent/activity";
import { contextSchema, planSchema } from "../../agent/commands";
import { layerReferences } from "../../agent/references";
import { checkModelSelection, imageEstimate } from "../billing/quota";
import { optionsSchema, providerForModel } from "../../agent/models";
import { storyboardLayers } from "../../agent/storyboard";
import { cardsFor, findThread, historyFor, identity, isUuid, owned, threadFor, threadsFor } from "./access";
import { initialOptions } from "./credentials";
import { memoryFor } from "./memory";
import { card, conversationArgs, settings } from "./tables";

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
      items: threads.flatMap(({ completion, draftKey, conversationKey, title }) => completion ? [{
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

function summarizeProposal(turn: Doc<"agentTurns">) {
  if (turn.status !== "ready" || !turn.plan) return;
  try {
    const { commands } = planSchema.parse(JSON.parse(turn.plan));
    if (!commands.length) return;
    const pageIds = new Set(commands.map(({ pageId }) => pageId));
    const newPages = commands.flatMap((command) => {
      if (command.tool !== "createPage") return [];
      const { pageId: id, name, width, height } = command;
      pageIds.delete(id);
      return [{ id, name, width, height }];
    });
    const { active, layers } = contextSchema.parse(JSON.parse(turn.context));
    const originalIds = new Set(layers.map(({ id }) => id));
    const modifiedIds = new Set(commands.flatMap((command) => {
      if (command.pageId !== active) return [];
      return layerReferences(command);
    }).filter((id) => originalIds.has(id)));
    return {
      id: turn._id,
      pageIds: [...pageIds],
      newPages,
      modifiedLayers: modifiedIds.size ? { pageId: active, ids: [...modifiedIds] } : undefined,
      createdAt: turn._creationTime,
    };
  } catch {
    // An unreadable historical plan should not prevent listing the other conversations.
    return undefined;
  }
}

export const conversations = query({
  args: { draftKey: v.string() },
  handler: async (ctx, { draftKey }) => {
    const threads = await threadsFor(ctx, await identity(ctx, draftKey)).collect();
    const main = threads.find((thread) => thread.conversationKey === undefined);
    const selected = threads.find((thread) => thread.lastSelected) ?? main;
    const additional = threads.filter((thread) => thread.conversationKey !== undefined);
    return Promise.all([main, ...additional].map(async (thread, index) => {
      const turn = thread?.active && !thread.working ? await ctx.db.get(thread.active) : undefined;
      return {
        conversationKey: thread?.conversationKey,
        lastSelected: thread === selected,
        title: thread?.title ?? `Conversation ${index + 1}`,
        working: thread?.working ?? (turn?.status === "planning" || turn?.status === "drawing"),
        completion: thread?.completion,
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
    if (previous?.conversationKey === conversationKey) return;
    if (conversationKey !== undefined) {
      const next = await findThread(ctx, { ...scope, conversationKey });
      if (!next) throw new ConvexError("Conversation introuvable.");
      await ctx.db.patch(next._id, { lastSelected: true });
    }
    if (previous) await ctx.db.patch(previous._id, { lastSelected: undefined });
  },
});

export const createConversation = mutation({
  args: { draftKey: v.string(), conversationKey: v.string() },
  handler: async (ctx, { draftKey, conversationKey }) => {
    const scope = { ...(await identity(ctx, draftKey)), conversationKey };
    if (!isUuid(conversationKey)) throw new ConvexError("Conversation invalide.");
    if (await findThread(ctx, scope)) return;
    await rateLimiter.limit(ctx, "agentEdit", { key: scope.ownerId, throws: true });
    await ctx.db.insert("agentThreads", { ...scope, settings: await initialOptions(ctx, scope.ownerId) });
  },
});

export const markCompletionRead = mutation({
  args: { ...conversationArgs, completionId: v.string() },
  handler: async (ctx, { draftKey, conversationKey, completionId }) => {
    const thread = await findThread(ctx, { ...(await identity(ctx, draftKey)), conversationKey });
    if (thread?.completion?.id === completionId && thread.completion.unread) {
      await ctx.db.patch(thread._id, { completion: { ...thread.completion, unread: false } });
      await markNotificationRead(ctx, thread.ownerId, thread.completion.notificationId);
    }
  },
});

export const get = query({
  args: conversationArgs,
  handler: async (ctx, { draftKey, conversationKey }) => {
    const scope = await identity(ctx, draftKey);
    const [thread, cards, memory] = await Promise.all([
      findThread(ctx, { ...scope, conversationKey }),
      cardsFor(ctx, scope),
      memoryFor(ctx, scope),
    ]);
    return {
      settings: optionsSchema.parse(thread?.settings ?? await initialOptions(ctx, scope.ownerId)),
      supportsPageSettings: true,
      cards,
      memory: memory?.pages ?? [],
      active: thread?.active,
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
          c.tool === "editImage" || c.tool === "updateLayer" || c.tool === "cutPanel" ||
          c.tool === "moveLayer" || c.tool === "removeFromPanel" || ("panelId" in c && c.panelId));
        const context = pending ? contextSchema.parse(JSON.parse(turn.context))
          : existing || turn.excluded?.length ? contextSchema.safeParse(JSON.parse(turn.context)).data : undefined;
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
          settings,
          text,
          annotations,
          attachments,
          referencePages,
          outputs,
          plan,
          partial,
          activity: activity ?? (operations && activityLabels(operations)),
          operations,
          calls,
          tokens,
          error,
          spent,
          costs: turn.costs,
          direction: turn.direction,
          replayedFrom: turn.replayedFrom,
          costKnown,
          imagePrice: providerForModel(settings.imageModel) === "trame" ? undefined : imagePrice,
          imageQuota: (status === "approval" || (status === "failed" && !!plan)) &&
            providerForModel(settings.imageModel) === "trame"
            ? await imageEstimate(ctx, turn) : undefined,
          retryPages: status === "failed" && !plan ? turn.narrative?.length : undefined,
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

export const saveCard = mutation({
  args: { draftKey: v.string(), id: v.optional(v.id("agentCards")), ...card },
  handler: async (ctx, { draftKey, id, name, description, kind, image }) => {
    const scope = await identity(ctx, draftKey);
    await rateLimiter.limit(ctx, "agentEdit", { key: scope.ownerId, throws: true });
    if (image) await owned(ctx, scope, image);
    const data = {
      ...scope,
      kind,
      name: comicText(name, 80, "Le nom", true),
      description: comicText(description, 1500, "La description"),
      image,
    };
    if (id) {
      await owned(ctx, scope, id);
      await ctx.db.replace(id, data);
    } else {
      if ((await cardsFor(ctx, scope)).length >= 8)
        throw new ConvexError("Limite de huit fiches par projet.");
      await ctx.db.insert("agentCards", data);
    }
  },
});

export const removeCard = mutation({
  args: { draftKey: v.string(), id: v.id("agentCards") },
  handler: async (ctx, { draftKey, id }) => {
    await owned(ctx, await identity(ctx, draftKey), id);
    await ctx.db.delete(id);
  },
});
