import { ConvexError } from "convex/values";
import { studioOnly, trameChat, trameImages } from "../../agent/catalog";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { activeSubscription, topupOffers, usageFor } from "./account";
import { configured, micros, monthlyBudget } from "./config";
import { activeCredits, allocate, creditLeft, creditSummary, reconcile } from "./credits";

// Conservative admission estimates, not the final price. Reconcile against
// usage.cost for each individual request, including intermediate tool calls.
const estimates = {
  "trame/flash": 0.02,
  "trame/flash-lite": 0.005,
  "trame/sonnet": 0.04,
  "trame/hydrogen": 0.03,
  "trame/seedream": 0.018,
  "trame/nano-banana": 0.10,
  "trame/nano-banana-3": 0.10,
  "trame/sunburst": 0.15,
} satisfies Record<keyof typeof trameChat | keyof typeof trameImages, number>;

type Model = keyof typeof estimates;
type Bucket = "chat" | "images";
type Turn = Doc<"agentTurns">;
const studioRequired = "Ce modèle nécessite Trame Studio. Choisissez un modèle Pro ou utilisez votre compte OpenRouter.";

export async function checkModelSelection(ctx: QueryCtx, ownerId: string, before: Turn["settings"], after: Turn["settings"]) {
  const selectingStudio = (["chatModel", "imageModel"] as const)
    .some((field) => before[field] !== after[field] && studioOnly(after[field]));
  if (selectingStudio && (await activeSubscription(ctx, ownerId))?.tier !== "studio")
    throw new ConvexError(studioRequired);
}

function estimate(model: string, price?: number) {
  const dollars = price && price > 0 ? price : estimates[model as Model];
  return Math.max(1, Math.ceil(dollars * micros));
}

async function access(ctx: QueryCtx, ownerId: string) {
  const sub = await activeSubscription(ctx, ownerId);
  if (!sub) return;
  const budget = monthlyBudget(sub.tier);
  if (!budget) return;
  const at = Date.now();
  const [usage, credits] = await Promise.all([usageFor(ctx, ownerId, sub.id), activeCredits(ctx, ownerId, at)]);
  // Legacy accounts only retain their last week. Import it once if it
  // started in this billing period, keeping its marker for pending calls.
  const current = usage && (usage.periodStart !== undefined
    ? usage.periodStart === sub.periodStart
    : usage.weekStart !== undefined && usage.weekStart >= sub.periodStart && usage.weekStart <= Date.now());
  const counters = {
    periodStart: sub.periodStart,
    weekStart: current ? usage.weekStart : undefined,
    chat: current ? usage.chat : 0,
    images: current ? usage.images : 0,
  };
  // Both counters include pending reservations and are updated in the same transaction.
  const monthly = Math.max(0, budget - counters.chat - counters.images);
  const remaining = credits.reduce((total, row) => total + creditLeft(row), monthly);
  return { usage, sub, budget, counters, monthly, remaining, credits, at };
}

export async function billingStatus(ctx: QueryCtx, ownerId: string) {
  if (!configured()) return;
  const state = await access(ctx, ownerId);
  const pro = monthlyBudget("pro");
  const studio = monthlyBudget("studio");
  const studioMultiplier = pro && studio ? studio / pro : undefined;
  if (!state) return { enabled: !!(pro || studio), studioMultiplier, subscription: null };
  const { budget, counters, sub, remaining, monthly, credits } = state;
  const percent = (amount: number) => 100 * amount / budget;
  const balance = percent(remaining);
  const included = (id: string) => sub.tier === "studio" || !studioOnly(id);
  return {
    enabled: true,
    studioMultiplier,
    subscription: {
      tier: sub.tier, canceling: sub.canceling, expiresAt: sub.expiresAt,
      resetsAt: sub.periodEnd, remaining: percent(monthly), available: balance,
      topup: creditSummary(credits, budget, sub.periodEnd),
      packs: await topupOffers(ctx, budget),
      // Older clients still check these fields before sending or approving a request.
      chat: balance, images: balance,
      usage: { chat: percent(counters.chat), images: percent(counters.images) },
      imageRates: Object.fromEntries(Object.keys(trameImages).filter(included)
        .map((id) => [id, percent(estimate(id))])),
      chatAvailable: Object.fromEntries(Object.keys(trameChat).filter(included)
        .map((id) => [id, remaining >= estimate(id)])),
    },
  };
}

export async function imageEstimate(ctx: QueryCtx, turn: Turn) {
  if (!turn.imagePrice) return;
  const sub = await activeSubscription(ctx, turn.ownerId);
  const budget = sub && monthlyBudget(sub.tier);
  if (budget && (sub.tier === "studio" || !studioOnly(turn.settings.imageModel)))
    return 100 * estimate(turn.settings.imageModel, turn.imagePrice) / budget;
}

export async function checkQuota(
  ctx: QueryCtx, ownerId: string, bucket: Bucket, model: string, price?: number, count = 1,
) {
  const state = await access(ctx, ownerId);
  if (!state) throw new ConvexError("Abonnement Trame indisponible. Choisissez un fournisseur personnel.");
  if (!Object.prototype.hasOwnProperty.call(bucket === "chat" ? trameChat : trameImages, model))
    throw new ConvexError("Modèle Trame indisponible.");
  if (state.sub.tier !== "studio" && studioOnly(model)) throw new ConvexError(studioRequired);
  const amount = estimate(model, price);
  if (!Number.isSafeInteger(amount) || count * amount > state.remaining) {
    throw new ConvexError("Quota Trame insuffisant pour cette demande. Choisissez un autre modèle ou un fournisseur personnel.");
  }
  return { ...state, amount };
}

export async function reserve(ctx: MutationCtx, turn: Turn, bucket: Bucket) {
  const chat = bucket === "chat";
  const { usage, sub, counters, amount, credits, budget, at, monthly } = await checkQuota(ctx, turn.ownerId, bucket,
    chat ? turn.settings.chatModel : turn.settings.imageModel, chat ? undefined : turn.imagePrice);
  const { parts, included } = await allocate(ctx, amount, monthly, sub.periodEnd, credits);
  const values = { ...counters, [bucket]: counters[bucket] + included };
  const usageId = usage?._id ?? await ctx.db.insert("trameUsage", {
    ownerId: turn.ownerId, subscriptionId: sub.id, ...values,
  });
  if (usage) await ctx.db.patch(usageId, values);
  await ctx.db.patch(turn._id, {
    reservation: {
      usageId, bucket, periodStart: sub.periodStart, amount,
      allocation: { parts, budget, at, periodEnd: sub.periodEnd },
    },
  });
}

// A missing price on a successful or indeterminate call keeps the estimate.
// A definitely unbilled rejection releases it. A late reply cannot touch a new period.
export async function settle(ctx: MutationCtx, turn: Turn, cost?: number) {
  const hold = turn.reservation;
  if (!hold) return;
  await ctx.db.patch(turn._id, { reservation: undefined });
  if (cost === undefined || !Number.isFinite(cost) || cost < 0) return;
  await reconcile(ctx, hold, Math.ceil(cost * micros));
}
