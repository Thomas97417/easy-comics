import type { FunctionReturnType } from "convex/server";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";

export type AgentConnection = FunctionReturnType<typeof api.agent.keys.connection>;
export type Subscription = NonNullable<NonNullable<AgentConnection["billing"]>["subscription"]>;
export const lowQuotaPercent = 10;

export function insufficientImages(sub: Subscription, estimate?: number) {
  return estimate !== undefined && estimate > sub.remaining + 1e-8;
}

// A positive remainder can still be too small to pay for a single call.
export function insufficientQuota(sub: Subscription | null | undefined, model: string) {
  if (!sub) return false;
  return sub.chatAvailable[model] === false || insufficientImages(sub, sub.imageRates[model]);
}

export function exhaustedQuota(sub: Subscription) {
  return sub.remaining <= 0 || (!Object.values(sub.chatAvailable).some(Boolean) &&
    Object.values(sub.imageRates).every((rate) => insufficientImages(sub, rate)));
}
