"use node";
import { createHash, randomBytes } from "node:crypto";
import { ConvexError, v } from "convex/values";
import { api, internal } from "../_generated/api";
import { action, type ActionCtx } from "../_generated/server";
import { SITE_URL } from "../env";
import { seal, unseal } from "./vault";

async function owner(ctx: ActionCtx): Promise<string> {
  const user = await ctx.runQuery(api.auth.getCurrentUser, {});
  if (!user) throw new ConvexError("Connectez-vous pour continuer.");
  return user._id;
}

export const begin = action({
  args: {},
  handler: async (ctx): Promise<string> => {
    const ownerId = await owner(ctx);
    const verifier = randomBytes(48).toString("base64url");
    const state = randomBytes(32).toString("base64url");
    await ctx.runMutation(internal.agent.keys.start, { ownerId, state, verifier: seal(ownerId, verifier) });
    const url = new URL("https://openrouter.ai/auth");
    url.search = new URLSearchParams({
      callback_url: new URL("/api/openrouter", SITE_URL).href,
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      state,
      key_label: "Easy Comics",
    }).toString();
    return url.href;
  },
});

export const finish = action({
  args: { state: v.string(), code: v.string() },
  handler: async (ctx, { state, code }): Promise<void> => {
    const ownerId = await owner(ctx);
    if (!code || code.length > 2048) throw new ConvexError("Autorisation invalide.");
    const pending = await ctx.runMutation(internal.agent.keys.consume, { ownerId, state });
    const response = await fetch("https://openrouter.ai/api/v1/auth/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        code_verifier: unseal(ownerId, pending.verifier),
        code_challenge_method: "S256",
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const data = response.ok ? await response.json() : null;
    if (!data || typeof data.key !== "string" || !data.key) throw new ConvexError("Autorisation refusée.");
    await ctx.runMutation(internal.agent.keys.save, {
      id: pending.id,
      sealed: seal(ownerId, data.key),
      keyHash: createHash("sha256").update(data.key).digest("hex"),
    });
  },
});
