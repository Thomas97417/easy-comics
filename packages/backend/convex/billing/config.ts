import { v, type Infer } from "convex/values";

export const plan = v.union(v.literal("pro"), v.literal("studio"));
export type Plan = Infer<typeof plan>;
export const micros = 1_000_000;
export const pack = v.union(v.literal("small"), v.literal("medium"), v.literal("large"));
export type Pack = Infer<typeof pack>;
export const packCredit = { small: 2.5 * micros, medium: 5 * micros, large: 10 * micros } satisfies Record<Pack, number>;

export function packProduct(size: Pack) {
  const ids = {
    small: process.env.POLAR_TOPUP_SMALL_PRODUCT_ID,
    medium: process.env.POLAR_TOPUP_MEDIUM_PRODUCT_ID,
    large: process.env.POLAR_TOPUP_LARGE_PRODUCT_ID,
  };
  const id = ids[size];
  if (id && !Object.values(products()).includes(id) && Object.values(ids).filter(value => value === id).length === 1)
    return id;
}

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
