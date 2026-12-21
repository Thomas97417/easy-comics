import { ConvexError } from "convex/values";
import {
  connectedPersonalProvider,
  defaultOptionsByProvider,
  providerNames, providerForModel,
  type AgentProvider,
  type DirectProvider,
  type ProviderConnections,
} from "../../agent/models";
import { billingStatus, checkQuota } from "../billing/quota";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export function openRouterKeyFor(ctx: QueryCtx, ownerId: string) {
  return ctx.db
    .query("agentKeys")
    .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
    .unique();
}

// Notify every open project through the existing connection query, without storing the balance.
export async function invalidateOpenRouterBalance(ctx: MutationCtx, ownerId: string, model: string) {
  if (providerForModel(model) !== "openrouter") return;
  const key = await openRouterKeyFor(ctx, ownerId);
  if (key?.sealed) await ctx.db.patch(key._id, { balanceRevision: (key.balanceRevision ?? 0) + 1 });
}

export function directKeysFor(ctx: QueryCtx, ownerId: string) {
  return ctx.db
    .query("agentProviderKeys")
    .withIndex("by_owner_provider", (q) => q.eq("ownerId", ownerId));
}

export function directKeyFor(ctx: QueryCtx, ownerId: string, provider: DirectProvider) {
  return ctx.db
    .query("agentProviderKeys")
    .withIndex("by_owner_provider", (q) => q.eq("ownerId", ownerId).eq("provider", provider))
    .unique();
}

export async function providerAccess(ctx: QueryCtx, ownerId: string) {
  const [openrouter, direct, billing] = await Promise.all([
    openRouterKeyFor(ctx, ownerId),
    directKeysFor(ctx, ownerId).collect(),
    billingStatus(ctx, ownerId),
  ]);
  const gemini = direct.find(({ provider }) => provider === "gemini");
  const openai = direct.find(({ provider }) => provider === "openai");
  const connections: ProviderConnections = {
    trame: !!billing?.subscription,
    openrouter: !!openrouter?.sealed,
    gemini: !!gemini,
    openai: !!openai,
  };
  const keyPreviews = direct.length ? { gemini: gemini?.preview, openai: openai?.preview } : undefined;
  return { connections, billing, keyHash: openrouter?.keyHash, balanceRevision: openrouter?.balanceRevision, keyPreviews };
}

export async function initialOptions(ctx: QueryCtx, ownerId: string) {
  const { connections } = await providerAccess(ctx, ownerId);
  if (connections.trame) return defaultOptionsByProvider.trame;
  return defaultOptionsByProvider[connectedPersonalProvider(connections) ?? "openrouter"];
}

export async function sealedProviderKey(ctx: QueryCtx, ownerId: string, provider: AgentProvider) {
  if (provider === "trame") return;
  const entry = provider === "openrouter"
    ? await openRouterKeyFor(ctx, ownerId)
    : await directKeyFor(ctx, ownerId, provider);
  return entry?.sealed;
}

export function missingConnection(provider: AgentProvider) {
  return provider === "openrouter"
    ? "Connectez votre compte OpenRouter."
    : `Ajoutez votre clé API ${providerNames[provider]} dans Paramètres → Sécurité.`;
}

export async function requireProvider(
  ctx: QueryCtx, ownerId: string, model: string, bucket: "chat" | "images", price?: number, count?: number,
) {
  const provider = providerForModel(model);
  if (provider === "trame") {
    await checkQuota(ctx, ownerId, bucket, model, price, count);
    return;
  }
  if (!(await sealedProviderKey(ctx, ownerId, provider))) {
    throw new ConvexError(missingConnection(provider));
  }
}
