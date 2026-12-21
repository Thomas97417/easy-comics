import { defineTable } from "convex/server";
import { v } from "convex/values";
import { pack } from "./config";

export const billingTables = {
  // Internal credit and usage are in millionths of a dollar. Polar prices
  // and cumulative refunds use the currency's minor unit.
  trameTopups: defineTable({
    ownerId: v.string(),
    customerId: v.string(),
    checkoutId: v.string(),
    productId: v.string(),
    pack,
    credit: v.number(),
    spent: v.number(),
    orderId: v.optional(v.string()),
    paidAt: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
    total: v.optional(v.number()),
    currency: v.optional(v.string()),
    net: v.optional(v.number()),
    refunded: v.optional(v.number()),
  }).index("by_checkout", ["checkoutId"])
    .index("by_order", ["orderId"])
    .index("by_owner_expiry", ["ownerId", "expiresAt"]),

  trameUsage: defineTable({
    ownerId: v.string(),
    subscriptionId: v.string(),
    periodStart: v.optional(v.number()),
    // Kept until renewal for reservations made before the monthly rollout.
    weekStart: v.optional(v.number()),
    chat: v.number(),
    images: v.number(),
  }).index("by_owner", ["ownerId", "subscriptionId"]),
};

const hold = {
  usageId: v.id("trameUsage"),
  bucket: v.union(v.literal("chat"), v.literal("images")),
  amount: v.number(),
};

export const reservation = v.union(
  v.object({ ...hold, periodStart: v.number(), allocation: v.optional(v.object({
    at: v.number(), budget: v.number(), periodEnd: v.number(),
    parts: v.array(v.object({ topupId: v.optional(v.id("trameTopups")), amount: v.number() })),
  })) }),
  v.object({ ...hold, weekStart: v.number() }),
);
