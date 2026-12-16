import { isRateLimitError, rateLimitNotice } from "@my-better-t-app/backend/rate-limit";
import { ConvexError } from "convex/values";

export class ComicRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function comicActionMessage(error: unknown, fallback: string) {
  if (isRateLimitError(error)) return rateLimitNotice(error.data.retryAfter).message;
  if (error instanceof ComicRequestError) return error.message;
  return error instanceof ConvexError && typeof error.data === "string" ? error.data : fallback;
}
