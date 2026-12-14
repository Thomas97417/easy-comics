"use node";
import { ConvexError, v } from "convex/values";
import { getProviderKeyPreview } from "../../agent/key-preview";
import { internal } from "../_generated/api";
import { action } from "../_generated/server";
import { authenticatedOwner } from "./access";
import { directProvider } from "./tables";
import { seal, unseal } from "./vault";

export const save = action({
  args: { provider: directProvider, apiKey: v.string() },
  handler: async (ctx, { provider, apiKey }): Promise<void> => {
    const ownerId = await authenticatedOwner(ctx);
    const key = apiKey.trim();
    if (!/^[\x21-\x7e]{1,512}$/.test(key)) throw new ConvexError("Saisissez une clé API valide.");
    await ctx.runMutation(internal.agent.keys.storeDirect, {
      provider,
      sealed: seal(ownerId, key, provider),
      preview: getProviderKeyPreview(key, provider),
    });
  },
});

export const ensurePreview = action({
  args: { provider: directProvider },
  handler: async (ctx, { provider }): Promise<void> => {
    const key = await ctx.runQuery(internal.agent.keys.directKeyWithoutPreview, { provider });
    if (!key) return;

    const { id, ownerId, sealed } = key;
    const preview = getProviderKeyPreview(unseal(ownerId, sealed, provider), provider);
    await ctx.runMutation(internal.agent.keys.storeDirectPreview, { id, sealed, preview });
  },
});
