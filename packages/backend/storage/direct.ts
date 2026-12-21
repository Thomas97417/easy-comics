import type { R2Bucket, Request as WorkerRequest } from "@cloudflare/workers-types";
import { directRequest, providerTimeout } from "./directRequest";
import { imageType, limitedBlob, maxImageBytes } from "./image";
import { sha256 } from "./signature";

const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number) => new Response(null, { status, headers });

async function rejection(response: Response) {
  const error = await limitedBlob(response, 16_384);
  const detail = await error?.text() ?? "";
  const status = /invalid_api_key|api_key_invalid|api key not valid|incorrect api key/i.test(detail) ? 401 :
    /insufficient_quota|billing_hard_limit/i.test(detail) ? 402 :
    [401, 402, 403, 404, 429].includes(response.status) ? response.status : 502;
  // Le fournisseur peut citer la clé ou une référence privée dans ses diagnostics.
  return new Response(null, { status: 502, headers: { ...headers, "X-Provider-Status": String(status) } });
}

type GeminiPart = { type: string; data?: string; mime_type?: string };
type GeminiOutput = { status: string; steps?: { type: string; content?: GeminiPart[] }[]; output_image?: GeminiPart };

function geminiImage(result: GeminiOutput) {
  if (result.status !== "completed") return;
  for (const step of result.steps ?? []) {
    if (step.type !== "model_output") continue;
    const image = step.content?.find(part => part.type === "image" && part.data);
    if (image) return image;
  }
  return result.output_image;
}

async function generatedImage(response: Response, provider: "gemini" | "openai") {
  const maxEncoded = maxImageBytes * 4 / 3;
  const blob = await limitedBlob(response, maxEncoded + 256 * 1024);
  if (!blob) return null;
  const result = JSON.parse(await blob.text());
  const part = provider === "gemini" ? geminiImage(result) : undefined;
  const encoded = provider === "gemini" ? part?.data : result.data?.[0]?.b64_json;
  if (typeof encoded !== "string" || !encoded.length || encoded.length > maxEncoded) return null;
  // Le décodage natif évite une chaîne binaire et une boucle JS de plusieurs millions d’octets.
  const bytes = (Uint8Array as typeof Uint8Array & { fromBase64(s: string): Uint8Array<ArrayBuffer> }).fromBase64(encoded);
  const contentType = imageType(bytes);
  if (!contentType || (part?.mime_type && part.mime_type !== contentType)) return null;
  return { bytes, info: { size: bytes.byteLength, contentType, sha256: await sha256(bytes.buffer) } };
}

export async function drawIllustration(request: WorkerRequest, bucket: R2Bucket, key: string, digest: string) {
  const length = Number(request.headers.get("content-length"));
  if (!/^agent\/[\w-]+\/[a-f0-9-]{36}$/.test(key) || !length || length > 128 * 1024) return fail(400);
  const body = await request.text();
  if (await sha256(body) !== digest) return fail(403);
  let job;
  try {
    job = directRequest(JSON.parse(body), new URL(request.url).origin);
  } catch {
    return fail(400);
  }
  if (!job) return fail(400);
  try {
    // Réserver la destination AVANT l’appel payant, même si deux POST arrivent simultanément.
    const slot = await bucket.put(key, new ArrayBuffer(0), { onlyIf: { etagDoesNotMatch: "*" } });
    if (!slot) return fail(409);
    const response = await fetch(job.url, {
      method: "POST", headers: job.headers, body: job.body, redirect: "manual", signal: AbortSignal.timeout(providerTimeout),
    });
    if (response.status !== 200) return await rejection(response);
    const image = await generatedImage(response, job.provider);
    if (!image) return fail(422);
    const { bytes, info } = image;
    const saved = await bucket.put(key, bytes, {
      onlyIf: { etagMatches: slot.etag }, httpMetadata: { contentType: info.contentType }, sha256: info.sha256,
    });
    return saved ? Response.json(info, { status: 201, headers }) : fail(502);
  } catch {
    return fail(502);
  }
}
