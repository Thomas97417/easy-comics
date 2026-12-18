import { v, type Infer } from "convex/values";

export const plan = v.union(v.literal("pro"), v.literal("studio"));
export type Plan = Infer<typeof plan>;
export const week = 7 * 24 * 60 * 60 * 1000;
export const micros = 1_000_000;

export function products() {
  return {
    pro: process.env.POLAR_PRO_PRODUCT_ID ?? "",
    studio: process.env.POLAR_STUDIO_PRODUCT_ID ?? "",
  };
}

export function configured() {
  const { pro, studio } = products();
  return !!(pro && studio && pro !== studio && process.env.POLAR_ORGANIZATION_TOKEN &&
    process.env.POLAR_WEBHOOK_SECRET && process.env.SITE_URL);
}

export function weeklyBudget(tier: Plan) {
  if (!process.env.TRAME_OPENROUTER_KEY) return;
  const studioBudget = tier === "studio" ? process.env.TRAME_WEEKLY_STUDIO_USD : undefined;
  const budget = studioBudget ?? process.env.TRAME_WEEKLY_USD;
  // Keep the full allowance on deployments still using the two previous settings.
  const amounts = budget === undefined
    ? [process.env.TRAME_WEEKLY_CHAT_USD, process.env.TRAME_WEEKLY_IMAGES_USD]
    : [budget];
  const parts = amounts.map((usd) => Math.round(Number(usd) * micros));
  if (parts.some((part) => !Number.isSafeInteger(part) || part <= 0)) return;
  const multiplier = tier === "studio" && studioBudget === undefined ? 4 : 1;
  const total = parts.reduce((sum, part) => sum + part, 0) * multiplier;
  if (Number.isSafeInteger(total)) return total;
}
