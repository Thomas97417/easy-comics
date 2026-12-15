import { defineTable } from "convex/server";
import { v } from "convex/values";

export const billingTables = {
  // Polar owns customers and subscriptions. Only usage lives here, including
  // outstanding reservations, in millionths of a dollar.
  trameUsage: defineTable({
    ownerId: v.string(),
    subscriptionId: v.string(),
    weekStart: v.number(),
    chat: v.number(),
    images: v.number(),
  }).index("by_owner", ["ownerId", "subscriptionId"]),
};

export const reservation = v.object({
  usageId: v.id("trameUsage"),
  weekStart: v.number(),
  bucket: v.union(v.literal("chat"), v.literal("images")),
  amount: v.number(),
});
