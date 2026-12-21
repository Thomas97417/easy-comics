import type { QueryCtx } from "../_generated/server";
import { polar } from "./client";
import { configured, monthlyBudget, packCredit, packProduct, products, type Pack, type Plan } from "./config";

// A failed renewal can still be recovered by Polar. Direct the customer to
// their portal until the subscription ends, even when AI access is suspended.
export async function requiresPortal(ctx: QueryCtx, ownerId: string) {
  const ids = Object.values(products());
  const all = await polar.listAllUserSubscriptions(ctx, { userId: ownerId });
  return all.some((sub) => ids.includes(sub.productId) &&
    ["active", "past_due", "unpaid", "trialing", "incomplete"].includes(sub.status) &&
    !sub.endedAt && (!sub.endsAt || Date.parse(sub.endsAt) > Date.now()));
}

export async function activeSubscription(ctx: QueryCtx, ownerId: string) {
  if (!configured()) return;
  const ids = products();
  const all = await polar.listAllUserSubscriptions(ctx, { userId: ownerId });
  const now = Date.now();
  // Only a signed subscription update stored by the component grants access.
  // Never sum quotas if two subscriptions overlap during a change of plan.
  for (const tier of ["studio", "pro"] as const) {
    for (const sub of all) {
      if (sub.productId !== ids[tier] || sub.status !== "active" || !sub.startedAt ||
          !sub.currentPeriodEnd || sub.recurringInterval !== "month" || (sub.recurringIntervalCount ?? 1) !== 1) continue;
      const periodStart = Date.parse(sub.currentPeriodStart);
      const periodEnd = Date.parse(sub.currentPeriodEnd);
      const endsAt = Math.min(...[sub.endsAt, sub.endedAt].flatMap((date) => date ? [Date.parse(date)] : []));
      const expiresAt = Math.min(periodEnd, endsAt);
      if (Date.parse(sub.startedAt) <= now && periodStart <= now && now < expiresAt) {
        return {
          tier, id: sub.id, periodStart, periodEnd, expiresAt,
          canceling: sub.cancelAtPeriodEnd || endsAt <= periodEnd,
        };
      }
    }
  }
}

async function fixedPrice(ctx: QueryCtx, id: string, recurring: boolean) {
  const product = await polar.getProduct(ctx, { productId: id });
  if (!product || product.isArchived || product.isRecurring !== recurring || product.trialInterval) return;
  if (recurring ? product.recurringInterval !== "month" || (product.recurringIntervalCount ?? 1) !== 1
    : product.recurringInterval != null) return;
  const prices = product.prices.filter((price) => !price.isArchived);
  const [price] = prices;
  if (prices.length !== 1 || price.amountType !== "fixed" || !price.priceCurrency || !price.priceAmount) return;
  if (price.priceAmount > 0) return { amount: price.priceAmount, currency: price.priceCurrency };
}

export async function monthlyOffer(ctx: QueryCtx, tier: Plan) {
  if (!monthlyBudget(tier)) return;
  const price = await fixedPrice(ctx, products()[tier], true);
  if (price) return { tier, ...price };
}

export async function topupOffer(ctx: QueryCtx, size: Pack) {
  const productId = packProduct(size);
  if (!productId) return;
  const price = await fixedPrice(ctx, productId, false);
  if (price) return { productId, ...price };
}

export async function topupOffers(ctx: QueryCtx, budget: number) {
  const offers = await Promise.all((Object.keys(packCredit) as Pack[]).map(async (size) => {
    const price = await topupOffer(ctx, size);
    if (price) return { size, amount: price.amount, currency: price.currency, percent: 100 * packCredit[size] / budget };
  }));
  return offers.filter(offer => offer !== undefined);
}

export function usageFor(ctx: QueryCtx, ownerId: string, subscriptionId: string) {
  return ctx.db.query("trameUsage")
    .withIndex("by_owner", (q) => q.eq("ownerId", ownerId).eq("subscriptionId", subscriptionId)).unique();
}
