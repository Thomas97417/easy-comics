import { defineTable } from "convex/server";
import { v } from "convex/values";

export const billingTables = {
  // Polar owns customers and subscriptions. Only usage lives here, including
  // outstanding reservations, in millionths of a dollar.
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
  v.object({ ...hold, periodStart: v.number() }),
  v.object({ ...hold, weekStart: v.number() }),
);
