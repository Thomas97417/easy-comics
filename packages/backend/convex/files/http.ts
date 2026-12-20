import type { ActionCtx } from "../_generated/server";
import { SITE_URL } from "../env";
import { rateLimitNotice } from "../../rate-limit";
import { rateLimiter, type FileOperation } from "../rateLimits";
import type { FileId } from "./model";
import { resolveFile } from "./storage";

export function headers() {
  return {
    "Access-Control-Allow-Origin": new URL(SITE_URL).origin,
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
  };
}

export function json(body: object, status = 200) {
  return Response.json(body, { status, headers: headers() });
}

export function fail(error: string, status: number) {
  return json({ error }, status);
}

export async function limitFileRequest(ctx: ActionCtx, name: FileOperation, userId: string) {
  const status = await rateLimiter.limit(ctx, name, { key: userId });
  if (status.ok) return;
  const { seconds, message } = rateLimitNotice(status.retryAfter);
  const response = fail(message, 429);
  response.headers.set("Retry-After", String(seconds));
  response.headers.set("Access-Control-Expose-Headers", "Retry-After");
  return response;
}

export async function download(ctx: ActionCtx, id: FileId) {
  const url = await resolveFile(ctx, id);
  if (!url) return fail("Ce fichier est temporairement indisponible.", 404);
  return new Response(null, { status: 302, headers: { ...headers(), Location: url } });
}
