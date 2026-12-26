import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { libraryItem, libraryShelf } from "./comics/library";
import { comicText, requireComicUser } from "./comics/shared";
import { publicChapterCount } from "./comics/visibility";
import { rateLimiter } from "./rateLimits";

const maxCollections = 100;

function collections(ctx: QueryCtx, userId: string) {
  return ctx.db.query("comicCollections").withIndex("by_user", q => q.eq("userId", userId)).take(maxCollections);
}

async function checkCollection(ctx: QueryCtx, userId: string, collectionId: Id<"comicCollections">) {
  const collection = await ctx.db.get(collectionId);
  if (collection?.userId !== userId) throw new ConvexError("Cette collection est introuvable.");
}

async function checkSeries(ctx: QueryCtx, seriesId: Id<"series">) {
  const series = await ctx.db.get(seriesId);
  if (!series || publicChapterCount(series) < 1) throw new ConvexError("Cette série est introuvable.");
}

async function reader(ctx: MutationCtx) {
  const { _id: userId } = await requireComicUser(ctx);
  await rateLimiter.limit(ctx, "reaction", { key: userId, throws: true });
  return userId;
}

export const list = query({
  args: { seriesId: v.optional(v.id("series")) },
  handler: async (ctx, { seriesId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return null;
    const [rows, items] = await Promise.all([
      collections(ctx, user._id),
      seriesId ? ctx.db.query("comicLibraryItems").withIndex("by_user_and_series", q =>
        q.eq("userId", user._id).eq("seriesId", seriesId)).take(maxCollections + 2) : [],
    ]);
    const selected = new Set(items.map(item => item.shelf));
    return {
      later: selected.has("later"), favorite: selected.has("favorite"),
      collections: rows.map(({ _id, name }) => ({ _id, name, selected: selected.has(_id) })),
    };
  },
});

// Depuis une fiche, créer la collection et y ranger la série en une seule opération.
export const create = mutation({
  args: { name: v.string(), seriesId: v.optional(v.id("series")) },
  handler: async (ctx, { name, seriesId }) => {
    const userId = await reader(ctx);
    if (seriesId) await checkSeries(ctx, seriesId);
    const title = await collectionName(ctx, userId, name);
    const shelf = await ctx.db.insert("comicCollections", { userId, name: title });
    if (seriesId) await ctx.db.insert("comicLibraryItems", { userId, seriesId, shelf });
    return shelf;
  },
});

async function collectionName(ctx: QueryCtx, userId: string, value: string, except?: Id<"comicCollections">) {
  const name = comicText(value.trim().replace(/\s+/g, " ").normalize(), 60, "Le nom de la collection", true);
  const rows = await collections(ctx, userId);
  if (rows.some(row => row._id !== except && row.name.toLowerCase() === name.toLowerCase())) {
    throw new ConvexError("Vous avez déjà une collection de ce nom.");
  }
  if (!except && rows.length >= maxCollections) throw new ConvexError("Vous avez atteint la limite de 100 collections.");
  return name;
}

export const rename = mutation({
  args: { collectionId: v.id("comicCollections"), name: v.string() },
  handler: async (ctx, { collectionId, name }) => {
    const userId = await reader(ctx);
    await checkCollection(ctx, userId, collectionId);
    await ctx.db.patch(collectionId, { name: await collectionName(ctx, userId, name, collectionId) });
  },
});

export const setItem = mutation({
  args: { seriesId: v.id("series"), shelf: libraryShelf, selected: v.boolean() },
  handler: async (ctx, { seriesId, shelf, selected }) => {
    const userId = await reader(ctx);
    if (shelf !== "later" && shelf !== "favorite") await checkCollection(ctx, userId, shelf);
    const existing = await libraryItem(ctx, userId, seriesId, shelf);
    if (selected === !!existing) return;
    if (existing) return ctx.db.delete(existing._id);
    await checkSeries(ctx, seriesId);
    await ctx.db.insert("comicLibraryItems", { userId, seriesId, shelf });
  },
});

async function removeItems(ctx: MutationCtx, userId: string, collectionId: Id<"comicCollections">) {
  const items = await ctx.db.query("comicLibraryItems").withIndex("by_user_and_shelf", q =>
    q.eq("userId", userId).eq("shelf", collectionId)).take(128);
  await Promise.all(items.map(item => ctx.db.delete(item._id)));
  if (items.length === 128) await ctx.scheduler.runAfter(0, internal.comicCollections.cleanup, { userId, collectionId });
}

export const cleanup = internalMutation({
  args: { userId: v.string(), collectionId: v.id("comicCollections") },
  handler: (ctx, { userId, collectionId }) => removeItems(ctx, userId, collectionId),
});

export const remove = mutation({
  args: { collectionId: v.id("comicCollections") },
  handler: async (ctx, { collectionId }) => {
    const userId = await reader(ctx);
    await checkCollection(ctx, userId, collectionId);
    await ctx.db.delete(collectionId);
    await removeItems(ctx, userId, collectionId);
  },
});
