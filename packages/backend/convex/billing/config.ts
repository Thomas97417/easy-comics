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

export function weeklyLimits(tier: Plan) {
  const multiplier = tier === "studio" ? 4 : 1;
  const chat = Math.round(Number(process.env.TRAME_WEEKLY_CHAT_USD) * micros) * multiplier;
  const images = Math.round(Number(process.env.TRAME_WEEKLY_IMAGES_USD) * micros) * multiplier;
  if (!process.env.TRAME_OPENROUTER_KEY || !Number.isSafeInteger(chat) || !Number.isSafeInteger(images) ||
      chat <= 0 || images <= 0) return;
  return { chat, images };
}
