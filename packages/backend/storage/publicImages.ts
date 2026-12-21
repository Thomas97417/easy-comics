import type { ExecutionContext, Request as WorkerRequest } from "@cloudflare/workers-types";

type Context = Pick<ExecutionContext, "waitUntil">;
declare const caches: { default: Cache };

// Les objets publiés ont un nom unique et ne sont jamais modifiés en place.
const publicPath = /^\/(?:publications\/(?:series\/)?[\w-]+|thumbnails\/catalog\/[\w-]+|avatars\/[\w-]+(?:\/thumbnails)?)\/[\w-]+$/;
const formats = /^image\/(?:jpeg|png|webp|gif|avif)$/;

function cacheKey(url: URL) {
  // L'URL interne ne dépend ni de la signature journalière ni des en-têtes du lecteur.
  return url.origin + "/cdn/v1" + url.pathname;
}

export async function evictImage(url: URL) {
  if (publicPath.test(url.pathname) && typeof caches !== "undefined") {
    await caches.default.delete(cacheKey(url)).catch(() => console.warn("Échec de la purge locale du cache d’images."));
  }
}

// Appeler uniquement une fois la signature, le verbe et l'expiration contrôlés.
export function isPublicImageRequest(request: WorkerRequest, url: URL) {
  const params = url.searchParams;
  return (request.method === "GET" || request.method === "HEAD") && params.get("cache") === "1" &&
    (publicPath.test(url.pathname) || url.pathname.startsWith("/files/")) &&
    !request.headers.has("Range") && !["prefix", "preview", "crop", "from"].some(name => params.has(name));
}

export async function publicImage(request: WorkerRequest, url: URL, ctx: Context | undefined, read: () => Promise<Response>) {
  // Les anciennes URL et les lectures de métadonnées conservent uniquement leur cache navigateur.
  const cache = ctx && request.method === "GET" && publicPath.test(url.pathname) && typeof caches !== "undefined"
    ? caches.default : undefined;
  const key = cacheKey(url);
  const hit = await cache?.match(key).catch(() => undefined);
  const image = hit ?? await read();
  if (image.status !== 200 || !formats.test(image.headers.get("Content-Type") ?? "")) return image;

  // Limiter à une heure la durée de vie dans les autres centres après une suppression.
  if (!hit && cache && ctx) {
    const copy = image.clone();
    copy.headers.set("Cache-Control", "public, max-age=3600");
    ctx.waitUntil(cache.put(key, copy).catch(() => console.warn("Échec de l’écriture dans le cache d’images.")));
  }
  const response = new Response(image.body, image);
  const remaining = Number(url.searchParams.get("exp")) - Math.ceil(Date.now() / 1000);
  const seconds = Math.max(0, Math.min(86400, remaining));
  response.headers.set("Cache-Control", `public, max-age=${seconds}, immutable, must-revalidate`);
  response.headers.set("X-Trame-Cache", hit ? "HIT" : cache ? "MISS" : "BYPASS");
  return response;
}
