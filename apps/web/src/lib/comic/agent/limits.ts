import type { FunctionReturnType } from "convex/server";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";

export type AgentConnection = FunctionReturnType<typeof api.agent.keys.connection>;
export type Subscription = NonNullable<NonNullable<AgentConnection["billing"]>["subscription"]>;

export function insufficientImages(sub: Subscription, estimate?: number) {
  return estimate !== undefined && estimate > sub.images + 1e-8;
}

// A positive remainder can still be too small to pay for a single call.
export function insufficientQuota(sub: Subscription | null | undefined, model: string) {
  if (!sub) return false;
  return sub.chatAvailable[model] === false || insufficientImages(sub, sub.imageRates[model]);
}

export function exhaustedQuotas(sub: Subscription) {
  const assistant = Object.values(sub.chatAvailable);
  const images = Object.values(sub.imageRates);
  return {
    chat: sub.chat <= 0 || (assistant.length > 0 && !assistant.some(Boolean)),
    images: sub.images <= 0 || (images.length > 0 && images.every((rate) => insufficientImages(sub, rate))),
  };
}
