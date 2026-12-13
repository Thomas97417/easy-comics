import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "../_generated/server";
import { comicText } from "../comics/shared";
import { contextSchema, defaultOptions, optionsSchema } from "../../agent/commands";
import { cardsFor, findThread, historyFor, identity, owned, threadFor } from "./access";
import { card, settings } from "./tables";

export const get = query({
  args: { draftKey: v.string() },
  handler: async (ctx, { draftKey }) => {
    const scope = await identity(ctx, draftKey);
    const [thread, cards] = await Promise.all([findThread(ctx, scope), cardsFor(ctx, scope)]);
    return {
      settings: optionsSchema.parse(thread?.settings ?? defaultOptions),
      cards,
      active: thread?.active,
    };
  },
});

export const messages = query({
  args: { draftKey: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { draftKey, paginationOpts }) => {
    const scope = await identity(ctx, draftKey);
    const result = await historyFor(ctx, scope).paginate(paginationOpts);
    return {
      ...result,
      page: result.page.map((turn) => {
        const { active, selection } =
          turn.status === "ready" || turn.status === "approval"
            ? contextSchema.parse(JSON.parse(turn.context))
            : { active: "", selection: [] };
        const {
          _id,
          requestId,
          status,
          settings,
          text,
          attachments,
          referencePages,
          outputs,
          plan,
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
          attachments,
          referencePages,
          outputs,
          plan,
          error,
          spent,
          costKnown,
          imagePrice,
          scope: { active, selection },
        };
      }),
    };
  },
});

export const configure = mutation({
  args: { draftKey: v.string(), settings },
  handler: async (ctx, args) => {
    const thread = await threadFor(ctx, await identity(ctx, args.draftKey));
    await ctx.db.patch(thread._id, { settings: optionsSchema.parse(args.settings) });
  },
});

export const saveCard = mutation({
  args: { draftKey: v.string(), id: v.optional(v.id("agentCards")), ...card },
  handler: async (ctx, { draftKey, id, name, description, kind, image }) => {
    const scope = await identity(ctx, draftKey);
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
