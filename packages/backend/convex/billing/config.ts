import { v, type Infer } from "convex/values";

export const plan = v.union(v.literal("pro"), v.literal("studio"));
export type Plan = Infer<typeof plan>;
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

function budgetMicros(multiplier: number, ...amounts: (string | undefined)[]) {
  const parts = amounts.map((usd) => Math.round(Number(usd) * micros));
  if (parts.some((part) => !Number.isSafeInteger(part) || part <= 0)) return;
  const total = parts.reduce((sum, part) => sum + part, 0) * multiplier;
  if (Number.isSafeInteger(total)) return total;
}

export function monthlyBudget(tier: Plan) {
  if (!process.env.TRAME_OPENROUTER_KEY) return;
  const studio = tier === "studio";
  const multiplier = studio ? 4 : 1;
  const { TRAME_MONTHLY_USD: proBudget, TRAME_MONTHLY_STUDIO_USD: studioBudget } = process.env;
  if (studio && studioBudget !== undefined) return budgetMicros(1, studioBudget);
  if (proBudget !== undefined) return budgetMicros(multiplier, proBudget);

  // Grant four legacy allowances once per billing period until migration.
  const { TRAME_WEEKLY_USD: proWeek, TRAME_WEEKLY_STUDIO_USD: studioWeek } = process.env;
  if (studio && studioWeek !== undefined) return budgetMicros(4, studioWeek);
  if (proWeek !== undefined) return budgetMicros(4 * multiplier, proWeek);
  return budgetMicros(4 * multiplier, process.env.TRAME_WEEKLY_CHAT_USD, process.env.TRAME_WEEKLY_IMAGES_USD);
}
