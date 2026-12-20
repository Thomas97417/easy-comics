import type { R2Bucket, R2Object } from "@cloudflare/workers-types";
import { hex } from "./signature";

export function validSource(key: string) {
  return /^(staging|files)\/[a-f0-9-]{36}$/.test(key);
}

// Le flux reste chez Cloudflare. Une nouvelle tentative ne peut jamais écraser la cible.
export async function copyObject(bucket: R2Bucket, key: string, url: URL) {
  const from = url.searchParams.get("from") ?? "";
  const size = Number(url.searchParams.get("size"));
  const type = url.searchParams.get("type");
  const sha256 = url.searchParams.get("sha256");
  if (!validSource(from) || !/^(projects|publications|thumbnails|agent|avatars)\//.test(key) ||
      !type || !sha256 || !/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(size) || size <= 0) return 400;
  const matches = (object: R2Object) => object.size === size && object.httpMetadata?.contentType === type &&
    !!object.checksums.sha256 && hex(object.checksums.sha256) === sha256;
  const existing = await bucket.head(key);
  if (existing) return matches(existing) ? 204 : 409;
  const source = await bucket.get(from);
  if (!source) return 404;
  if (!matches(source)) {
    await source.body.cancel();
    return 409;
  }
  await bucket.put(key, source.body, {
    httpMetadata: source.httpMetadata, sha256, onlyIf: { etagDoesNotMatch: "*" },
  });
  const result = await bucket.head(key);
  return result && matches(result) ? 204 : 409;
}
