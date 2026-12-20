import type { R2Bucket, Request as WorkerRequest } from "@cloudflare/workers-types";
import { hex, verify } from "./signature";

type Env = { FILES: R2Bucket; FILES_SECRET: string };
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "Cache-Control": "private, no-store",
};

function empty(status: number) {
  return new Response(null, { status, headers });
}

export default {
  async fetch(request: WorkerRequest, env: Env) {
    const url = new URL(request.url);
    const key = url.pathname.slice(1);
    const method = request.method;
    if (method === "OPTIONS") return empty(204);
    if (!env.FILES_SECRET || !/^[\w/-]+$/.test(key) || !await verify(url, method, env.FILES_SECRET)) return empty(403);
    if (method === "DELETE") {
      await env.FILES.delete(key);
      return empty(204);
    }
    if (method === "PUT") {
      const contentType = url.searchParams.get("type");
      const sha256 = url.searchParams.get("sha256");
      const size = Number(url.searchParams.get("size"));
      if (!contentType || !sha256 || !request.body || !size || size > 80 * 1024 * 1024 ||
        size !== Number(request.headers.get("Content-Length")) || request.headers.get("Content-Type") !== contentType) {
        return empty(400);
      }
      // Les URL d’envoi ne permettent jamais de remplacer un objet déjà validé.
      const saved = await env.FILES.put(key, request.body, {
        httpMetadata: { contentType }, sha256, onlyIf: { etagDoesNotMatch: "*" },
      });
      return empty(saved ? 201 : 412);
    }
    if (method !== "GET" && method !== "HEAD") return empty(405);
    const length = Number(url.searchParams.get("prefix"));
    const object = method === "HEAD" ? await env.FILES.head(key) :
      await env.FILES.get(key, length ? { range: { offset: 0, length } } : undefined);
    if (!object) return empty(404);
    const resp = new Headers(headers);
    resp.set("Content-Length", String(length || object.size));
    resp.set("X-File-Size", String(object.size));
    resp.set("Content-Type", object.httpMetadata?.contentType ?? "application/octet-stream");
    if (object.checksums.sha256) resp.set("X-File-Sha256", hex(object.checksums.sha256));
    if (url.searchParams.get("cache") === "1") resp.set("Cache-Control", "public, max-age=86400, immutable");
    return new Response("body" in object ? object.body as ReadableStream : null, { headers: resp });
  },
};
