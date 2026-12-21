import { sha256 } from "../storage/signature";
import worker from "../storage/worker";

export const origin = "https://files.test";
export const secret = "local-test-secret-for-signed-url-checks";

export function fakeBucket({ IMAGES, bucket = new Map(), ctx } = {}) {
  const FILES = {
    async put(key, stream, { httpMetadata = {}, sha256: expected, onlyIf }) {
      const blob = await new Response(stream, { headers: { "Content-Type": httpMetadata.contentType } }).blob();
      if (expected && await sha256(blob) !== expected) throw new Error("Checksum");
      const checksums = { sha256: await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()) };
      // Vérification et écriture atomiques, y compris si plusieurs PUT arrivent ensemble.
      if (bucket.has(key) && onlyIf.etagDoesNotMatch === "*") return null;
      if (onlyIf.etagMatches && bucket.get(key)?.etag !== onlyIf.etagMatches) return null;
      const etag = crypto.randomUUID();
      bucket.set(key, { blob, httpMetadata, size: blob.size, checksums, etag });
      return { key, etag };
    },
    head: async key => bucket.get(key),
    get: async (key, options) => {
      const entry = bucket.get(key);
      return entry && {
        ...entry, body: entry.blob.slice(0, options?.range?.length ?? entry.size).stream(),
        json: async () => JSON.parse(await entry.blob.text()),
      };
    },
    delete: async key => bucket.delete(key),
  };
  return (url, init) => {
    const request = new Request(url, init);
    // Le transport HTTP ajoute cet en-tête pour les corps de taille connue.
    if (init?.body instanceof Blob && !request.headers.has("Content-Length")) {
      request.headers.set("Content-Length", String(init.body.size));
    }
    if (typeof init?.body === "string" && !request.headers.has("Content-Length")) {
      request.headers.set("Content-Length", String(Buffer.byteLength(init.body)));
    }
    return worker.fetch(request, { FILES, FILES_SECRET: secret, IMAGES }, ctx);
  };
}

