import type { ExecutionContext, ImagesBinding, R2Bucket, R2ObjectBody, Request as WorkerRequest } from "@cloudflare/workers-types";
import { hex, verify } from "./signature";
import { copyObject, validSource } from "./copy";
import { importIllustration } from "./openrouter";
import { drawIllustration } from "./direct";
import { previewImage } from "./preview";
import { catalogThumbnails } from "./catalog";
import { evictImage, isPublicImageRequest, publicImage } from "./publicImages";

type Env = { FILES: R2Bucket; FILES_SECRET: string; IMAGES: ImagesBinding };
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "Cache-Control": "private, no-store",
  "X-Trame-Cache": "BYPASS",
};

function empty(status: number) {
  return new Response(null, { status, headers });
}

export default {
  async fetch(request: WorkerRequest, env: Env, ctx?: Pick<ExecutionContext, "waitUntil">) {
    const url = new URL(request.url);
    const key = url.pathname.slice(1);
    const method = request.method;
    if (method === "OPTIONS") return empty(204);
    if (!env.FILES_SECRET || !/^[\w/-]+$/.test(key) || !await verify(url, method, env.FILES_SECRET)) return empty(403);
    const catalog = method === "POST" && (url.searchParams.has("card") || url.searchParams.has("search"));
    if (method === "POST" && !catalog) {
      const drawing = url.searchParams.get("draw");
      if (drawing) return drawIllustration(request, env.FILES, key, drawing);
      const hash = url.searchParams.get("import");
      if (hash) return importIllustration(request, env.FILES, key, hash);
      return empty(await copyObject(env.FILES, key, url));
    }
    if (method === "DELETE") {
      await env.FILES.delete(key);
      await evictImage(url);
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
    if (!catalog && method !== "GET" && method !== "HEAD") return empty(405);
    if (catalog && !validSource(key) && !/^publications\/(series\/)?[\w-]+\/[a-f0-9-]{36}$/.test(key)) return empty(400);
    const read = () => readObject(env, url, key, method);
    return isPublicImageRequest(request, url) ? publicImage(request, url, ctx, read) : read();
  },
};

async function readObject(env: Env, url: URL, key: string, method: string) {
  const length = Number(url.searchParams.get("prefix"));
  const read = (path: string) => method === "HEAD" ? env.FILES.head(path) :
    env.FILES.get(path, length ? { range: { offset: 0, length } } : undefined);
  let object = await read(key);
  const from = url.searchParams.get("from");
  if (!object && from && validSource(from)) object = await read(from);
  // Les liens signés avant la migration restent lisibles jusqu’à leur expiration.
  if (!object && key.startsWith("files/") && validSource(key)) {
    const aliases = await env.FILES.get("redirects/legacy");
    const target = aliases && (await aliases.json<Record<string, string>>())[key];
    if (target) object = await read(target);
  }
  if (!object) return empty(404);
  if (method === "POST") return catalogThumbnails(env.FILES, env.IMAGES, object as R2ObjectBody, url.searchParams);
  if (url.searchParams.has("preview") && "body" in object) {
    return previewImage(env.IMAGES, object as R2ObjectBody, url.searchParams, headers);
  }
  const resp = new Headers(headers);
  resp.set("Content-Length", String(length || object.size));
  resp.set("X-File-Size", String(object.size));
  resp.set("Content-Type", object.httpMetadata?.contentType ?? "application/octet-stream");
  if (object.checksums.sha256) resp.set("X-File-Sha256", hex(object.checksums.sha256));
  return new Response("body" in object ? object.body as ReadableStream : null, { headers: resp });
}
