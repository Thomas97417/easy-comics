import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import { action, internalAction, internalMutation, query } from "../_generated/server";
import { requireComicUser } from "../comics/shared";
import { rateLimiter } from "../rateLimits";
import { monthlyOffer, requiresPortal } from "./account";
import { polar } from "./client";
import { configured, plan, products } from "./config";

export const syncProducts = internalAction({
  args: {},
  handler: async (ctx) => polar.syncProducts(ctx),
});

export const offers = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireComicUser(ctx);
    const purchase = await ctx.db.query("trameTopups")
      .withIndex("by_owner_expiry", q => q.eq("ownerId", user._id).gt("expiresAt", 0)).first();
    const hasTopups = purchase ? true : undefined;
    if (!configured()) return { hasTopups, portal: false, plans: [] };
    const customer = await polar.getCustomerByUserId(ctx, user._id);
    if (customer && await requiresPortal(ctx, user._id)) return { hasTopups, portal: true, plans: [], manageOnly: true };
    const plans = await Promise.all([monthlyOffer(ctx, "pro"), monthlyOffer(ctx, "studio")]);
    return { hasTopups, portal: !!customer, plans: plans.filter((item) => item !== undefined) };
  },
});

const destination = v.union(plan, v.literal("portal"));

export const customer = internalMutation({
  args: { destination },
  handler: async (ctx, { destination }) => {
    const user = await requireComicUser(ctx);
    await rateLimiter.limit(ctx, "billing", { key: user._id, throws: true });
    if (!user.emailVerified) throw new ConvexError("Vérifiez votre adresse e-mail avant de continuer.");
    if (!configured()) throw new ConvexError("Abonnements indisponibles pour le moment.");
    if (destination !== "portal") {
      if (await requiresPortal(ctx, user._id))
        throw new ConvexError("Vous avez déjà un abonnement. Gérez-le dans le portail Polar.");
      if (!await monthlyOffer(ctx, destination))
        throw new ConvexError("Cette offre est indisponible pour le moment.");
    }
    return { userId: user._id as string, email: user.email };
  },
});

// Never accept a customer, product id or redirect URL from the browser.
export const redirect = action({
  args: { destination },
  handler: async (ctx, { destination }): Promise<string> => {
    const user = await ctx.runMutation(internal.billing.polar.customer, { destination });
    const target = new URL("/settings?section=subscription", process.env.SITE_URL);
    try {
      if (destination === "portal") {
        const session = await polar.createCustomerPortalSession(ctx, { userId: user.userId, returnUrl: target.href });
        return session.url;
      }
      target.searchParams.set("checkout", "success");
      const session = await polar.createCheckoutSession(ctx, {
        ...user, productIds: [products()[destination]], origin: target.origin, successUrl: target.href,
      });
      return session.url;
    } catch {
      throw new ConvexError("Impossible d’ouvrir Polar. Réessayez dans quelques instants.");
    }
  },
});
