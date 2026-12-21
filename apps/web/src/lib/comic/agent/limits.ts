import type { FunctionReturnType } from "convex/server";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";

export type AgentConnection = FunctionReturnType<typeof api.agent.keys.connection>;
export type Subscription = NonNullable<NonNullable<AgentConnection["billing"]>["subscription"]>;
export const lowQuotaPercent = 10;

// All model estimates use the monthly allowance as their unit, even when
// the request is funded by a mix of the subscription and purchased credit.
export function availableQuota(sub: Subscription) {
  return sub.available ?? sub.remaining;
}

export function insufficientImages(sub: Subscription, estimate?: number) {
  return estimate !== undefined && estimate > availableQuota(sub) + 1e-8;
}

// A positive remainder can still be too small to pay for a single call.
export function insufficientQuota(sub: Subscription | null | undefined, model: string) {
  if (!sub) return false;
  return sub.chatAvailable[model] === false || insufficientImages(sub, sub.imageRates[model]);
}

export function exhaustedQuota(sub: Subscription) {
  return availableQuota(sub) <= 0 || (!Object.values(sub.chatAvailable).some(Boolean) &&
    Object.values(sub.imageRates).every((rate) => insufficientImages(sub, rate)));
}
