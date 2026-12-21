import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import { action, internalMutation, query, type QueryCtx } from "../_generated/server";
import { requireComicUser } from "../comics/shared";
import { rateLimiter } from "../rateLimits";
import { activeSubscription, topupOffer } from "./account";
import { polar } from "./client";
import { monthlyBudget, pack, packCredit } from "./config";
import { creditLeft } from "./credits";

const validity = 90 * 86_400_000;

function byCheckout(ctx: QueryCtx, checkoutId: string) {
  return ctx.db.query("trameTopups").withIndex("by_checkout", q => q.eq("checkoutId", checkoutId)).unique();
}

export const authorize = internalMutation({
  args: { size: pack },
  handler: async (ctx, { size }) => {
    const user = await requireComicUser(ctx);
    await rateLimiter.limit(ctx, "billing", { key: user._id, throws: true });
    if (!user.emailVerified) throw new ConvexError("Vérifiez votre adresse e-mail avant de continuer.");
    const sub = await activeSubscription(ctx, user._id);
    if (!sub || !monthlyBudget(sub.tier)) throw new ConvexError("Un abonnement Trame actif est requis.");
    const offer = await topupOffer(ctx, size);
    const customer = await polar.getCustomerByUserId(ctx, user._id);
    if (!offer || !customer) throw new ConvexError("Cette recharge est indisponible.");
    return { userId: user._id as string, email: user.email, productId: offer.productId, customerId: customer.id };
  },
});

// Save the server-selected customer, product and capacity before exposing the checkout URL.
export const remember = internalMutation({
  args: { checkoutId: v.string(), customerId: v.string(), productId: v.string(), size: pack },
  handler: async (ctx, { size, ...session }) => {
    const user = await requireComicUser(ctx);
    if (await byCheckout(ctx, session.checkoutId)) throw new ConvexError("Paiement déjà ouvert.");
    const id = await ctx.db.insert("trameTopups", {
      ...session, ownerId: user._id, pack: size, credit: packCredit[size], spent: 0,
    });
    await ctx.scheduler.runAfter(validity, internal.billing.orders.discardPending, { id });
  },
});

export const discardPending = internalMutation({
  args: { id: v.id("trameTopups") },
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get(id);
    if (row && !row.orderId) await ctx.db.delete(id);
  },
});

export const checkout = action({
  args: { size: pack },
  handler: async (ctx, { size }): Promise<string> => {
    const { userId, email, productId, customerId } = await ctx.runMutation(internal.billing.orders.authorize, { size });
    const target = new URL("/settings?section=subscription", process.env.SITE_URL);
    try {
      const session = await polar.createCheckoutSession(ctx, {
        userId, email, productIds: [productId], origin: target.origin,
        successUrl: target.href + "&recharge={CHECKOUT_ID}",
      });
      await ctx.runMutation(internal.billing.orders.remember, { checkoutId: session.id, customerId, productId, size });
      return session.url;
    } catch {
      throw new ConvexError("Impossible d’ouvrir Polar pour le moment.");
    }
  },
});

// Only verified Polar notifications reach this mutation. Refunds are cumulative
// and may arrive before the paid event. Neither retries nor product rotations
// can extend the original validity or credit a second account.
export const record = internalMutation({
  args: {
    checkoutId: v.string(), customerId: v.string(), productId: v.string(), orderId: v.string(),
    total: v.number(), currency: v.string(), net: v.number(), refunded: v.number(), paidAt: v.optional(v.number()),
  },
  handler: async (ctx, { checkoutId, customerId, productId, orderId, net, total, currency, refunded, paidAt }) => {
    const row = await byCheckout(ctx, checkoutId);
    if (!row || row.customerId !== customerId || row.productId !== productId || !orderId ||
        (row.orderId && row.orderId !== orderId) || !Number.isSafeInteger(net) || net <= 0 ||
        !Number.isSafeInteger(refunded) || refunded < 0 || !Number.isSafeInteger(total) || total <= 0 ||
        (paidAt !== undefined && !Number.isFinite(paidAt))) return;
    if (!row.orderId) {
      const duplicate = await ctx.db.query("trameTopups").withIndex("by_order", q => q.eq("orderId", orderId)).unique();
      if (duplicate) return;
    } else if (net !== row.net || currency !== row.currency) return;
    const payment = !row.paidAt && paidAt ? { paidAt, expiresAt: paidAt + validity } : {};
    await ctx.db.patch(row._id, {
      orderId, net, total, currency, refunded: Math.max(row.refunded ?? 0, Math.min(net, refunded)), ...payment,
    });
  },
});

export const receipt = query({
  args: { checkoutId: v.string() },
  handler: async (ctx, { checkoutId }) => {
    const user = await requireComicUser(ctx);
    const row = await byCheckout(ctx, checkoutId);
    if (!row || row.ownerId !== user._id) return null;
    return { size: row.pack, paid: !!row.paidAt, refunded: !!row.refunded };
  },
});

export const history = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await requireComicUser(ctx);
    const result = await ctx.db.query("trameTopups")
      .withIndex("by_owner_expiry", q => q.eq("ownerId", user._id).gt("expiresAt", 0))
      .order("desc").paginate(paginationOpts);
    return { ...result, page: result.page.map(row => ({
      id: row._id, size: row.pack, paidAt: row.paidAt!, expiresAt: row.expiresAt!,
      amount: row.total!, currency: row.currency!, remaining: 100 * creditLeft(row) / row.credit,
      refund: !row.refunded ? null : row.refunded === row.net ? "full" as const : "partial" as const,
    })) };
  },
});
