import type { R2Bucket, Request as WorkerRequest } from "@cloudflare/workers-types";
import { imageType, limitedBlob, maxImageBytes } from "./image";
import { isRouterOutput, maxSourceLength } from "./routerUrls";
import { sha256 } from "./signature";

async function download(source: string) {
  const signal = AbortSignal.timeout(30_000);
  const response = await fetch(source, { redirect: "manual", signal });
  if (![301, 302, 303, 307, 308].includes(response.status)) return response;
  const target = response.headers.get("location");
  await response.body?.cancel();
  if (!isRouterOutput(target)) throw new Error("Redirection refusée.");
  // Workers ne prend pas en charge redirect: "error". Toute nouvelle redirection
  // reste visible et sera refusée par le contrôle du statut 200.
  return fetch(target, { redirect: "manual", signal });
}

export async function importIllustration(request: WorkerRequest, bucket: R2Bucket, key: string, hash: string) {
  const size = Number(request.headers.get("content-length"));
  if (!/^agent\/[\w-]+\/[a-f0-9-]{36}$/.test(key) || !size || size > maxSourceLength) return new Response(null, { status: 400 });
  // L'URL confidentielle reste dans le corps. La signature du POST couvre son empreinte.
  const source = await request.text();
  if (await sha256(source) !== hash || !isRouterOutput(source)) return new Response(null, { status: 403 });
  try {
    const response = await download(source);
    if (response.status !== 200) {
      await response.body?.cancel();
      return new Response(null, { status: 502 });
    }
    const blob = await limitedBlob(response, maxImageBytes);
    if (!blob?.size) return new Response(null, { status: 413 });
    const bytes = await blob.arrayBuffer();
    const contentType = imageType(new Uint8Array(bytes));
    if (!contentType || (blob.type && blob.type !== "application/octet-stream" && blob.type !== contentType)) {
      return new Response(null, { status: 415 });
    }
    const info = { contentType, size: blob.size, sha256: await sha256(bytes) };
    const saved = await bucket.put(key, bytes, {
      onlyIf: { etagDoesNotMatch: "*" }, httpMetadata: { contentType }, sha256: info.sha256,
    });
    if (!saved) return new Response(null, { status: 409 });
    return Response.json(info, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    // Les erreurs de fetch peuvent contenir l'URL de téléchargement.
    return new Response(null, { status: 502 });
  }
}
