import { imageModels } from "../agent/catalog";
import { imageTypes } from "./image";

export const imageRatios = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"] as const;
export const openaiRatios = ["1:1", "2:3", "3:2"] as const;
const openaiSizes = { "1:1": "1024x1024", "2:3": "1024x1536", "3:2": "1536x1024" } as const;

export const providerTimeout = 220_000;
export const maxDrawingReferences = 16;
export type DirectDrawing = {
  model: string;
  apiKey: string;
  prompt: string;
  aspect: typeof imageRatios[number];
  references: { url: string; mimeType: string }[];
};

function privateReference(origin: string, ref: DirectDrawing["references"][number]) {
  if (!ref || !imageTypes.some(type => type === ref.mimeType) || typeof ref.url !== "string") return false;
  const url = new URL(ref.url);
  return url.origin === origin && !url.username && !url.password && url.searchParams.has("sig") &&
    !url.searchParams.has("cache") && !url.searchParams.has("prefix");
}

// Construire la requête depuis le catalogue. Le corps signé ne choisit jamais l’hôte ni les en-têtes.
export function directRequest(job: DirectDrawing, origin: string) {
  const { model: id, apiKey, prompt, references, aspect } = job;
  if (typeof id !== "string" || !Object.prototype.hasOwnProperty.call(imageModels, id) || typeof apiKey !== "string" ||
    !/^[\x21-\x7e]{1,512}$/.test(apiKey) || typeof prompt !== "string" || !prompt.trim() ||
    !imageRatios.includes(aspect) || !Array.isArray(references) || references.length > maxDrawingReferences ||
    !references.every(ref => privateReference(origin, ref))) return null;

  const { provider, model } = imageModels[id as keyof typeof imageModels];
  const headers = new Headers({ "Content-Type": "application/json" });
  if (provider === "gemini") {
    headers.set("x-goog-api-key", apiKey);
    headers.set("Api-Revision", "2026-05-20");
    const input = references.length ? [
      { type: "text", text: prompt },
      ...references.map(({ url, mimeType }) => ({ type: "image", uri: url, mime_type: mimeType })),
    ] : prompt;
    return {
      provider, headers, url: "https://generativelanguage.googleapis.com/v1beta/interactions",
      body: JSON.stringify({
        model, input, store: false, stream: false,
        response_format: { type: "image", aspect_ratio: aspect, image_size: "1K" },
      }),
    };
  }
  if (provider !== "openai" || !openaiRatios.some(ratio => ratio === aspect)) return null;
  headers.set("Authorization", "Bearer " + apiKey);
  const images = references.length ? references.map(ref => ({ image_url: ref.url })) : undefined;
  return {
    provider, headers, url: "https://api.openai.com/v1/images/" + (images ? "edits" : "generations"),
    body: JSON.stringify({
      model, prompt, images, n: 1, size: openaiSizes[aspect as keyof typeof openaiSizes],
      quality: "medium", output_format: "png",
    }),
  };
}
