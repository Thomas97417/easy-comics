import { SECOND } from "@convex-dev/rate-limiter";

export { isRateLimitError } from "@convex-dev/rate-limiter";

export function rateLimitNotice(retryAfter: number) {
  const seconds = Math.max(1, Math.ceil(retryAfter / SECOND));
  const message = `Trop de demandes. Réessayez dans ${seconds} seconde${seconds > 1 ? "s" : ""}.`;
  return { seconds, message };
}
