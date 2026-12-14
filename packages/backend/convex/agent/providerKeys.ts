"use node";
import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import { action } from "../_generated/server";
import { authenticatedOwner } from "./access";
import { directProvider } from "./tables";
import { seal } from "./vault";

export const save = action({
  args: { provider: directProvider, apiKey: v.string() },
  handler: async (ctx, { provider, apiKey }): Promise<void> => {
    const ownerId = await authenticatedOwner(ctx);
    const key = apiKey.trim();
    if (!/^[\x21-\x7e]{1,512}$/.test(key)) throw new ConvexError("Saisissez une clé API valide.");
    await ctx.runMutation(internal.agent.keys.storeDirect, { provider, sealed: seal(ownerId, key, provider) });
  },
});
