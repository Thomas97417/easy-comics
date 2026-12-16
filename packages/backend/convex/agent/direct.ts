"use node";
import { generateImage } from "@tanstack/ai";
import { createGeminiImage } from "@tanstack/ai-gemini";
import { createOpenaiImage } from "@tanstack/ai-openai";
import { imageModels, providerNames, type DirectProvider } from "../../agent/models";
import type { Drawing } from "../../agent/validate";
import type { Doc } from "../_generated/dataModel";
import {
  closestRatio, drawingPrompt, imageRatios, inlineImage, ProviderError, providerTimeout,
  type DrawingResponse, type Reference,
} from "./generation";

export const geminiConfig = {
  baseURL: "https://generativelanguage.googleapis.com",
  vertexai: false,
  httpOptions: { timeout: providerTimeout },
};
export const openaiConfig = {
  baseURL: "https://api.openai.com/v1",
  organization: null,
  project: null,
  logLevel: "off" as const,
  timeout: providerTimeout,
  maxRetries: 0,
};
const openaiSizes = { "1:1": "1024x1024", "2:3": "1024x1536", "3:2": "1536x1024" } as const;

type Turn = Doc<"agentTurns">;

export async function draw(key: string, turn: Turn, drawing: Drawing, references: Reference[]): Promise<DrawingResponse> {
  const model = imageModels[turn.settings.imageModel as keyof typeof imageModels];
  if (!model || model.provider === "openrouter" || model.provider === "trame") throw new ProviderError("Modèle d’illustration indisponible.");
  const text = drawingPrompt(turn, drawing, references);
  const prompt = references.length ? [{ type: "text", content: text } as const, ...references.map(inlineImage)] : text;
  const options = { prompt, threadId: turn._id, numberOfImages: 1, timeout: providerTimeout, debug: false };
  const result = model.provider === "gemini"
    ? await generateImage({
        ...options,
        adapter: createGeminiImage(model.model, key, geminiConfig),
        size: `${closestRatio(drawing.aspect, imageRatios)}_1K`,
        modelOptions: { store: false },
      })
    : await generateImage({
        ...options,
        adapter: createOpenaiImage(model.model, key, openaiConfig),
        size: openaiSizes[closestRatio(drawing.aspect, ["1:1", "2:3", "3:2"])],
        modelOptions: { quality: "medium", output_format: "png" },
      });
  return { base64: result.images[0]?.b64Json };
}

export function directError(provider: DirectProvider, error: unknown) {
  const name = providerNames[provider];
  const status = error instanceof Error && "status" in error ? error.status : undefined;
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  const details = error instanceof Error ? error.message : "";
  if (status === 401 || code === "invalid_api_key" || /api_key_invalid|api key not valid|incorrect api key|unauthenticated/i.test(details)) {
    return `Clé API refusée par ${name}. Remplacez-la dans Paramètres → Sécurité.`;
  }
  if (status === 402 || code === "insufficient_quota" || /insufficient_quota|billing_hard_limit/i.test(details)) {
    return `Vérifiez les crédits et la facturation de votre compte ${name} avant de reprendre.`;
  }
  if (status === 429 || /rate.limit|resource_exhausted|quota/i.test(details)) {
    return `Limite ${name} atteinte. Vérifiez le quota de votre compte avant de reprendre.`;
  }
  if (status === 403 || status === 404 || /permission_denied|model_not_found|does not have access/i.test(details)) {
    return `Vérifiez que votre compte ${name} a accès au modèle sélectionné.`;
  }
  return `Demande interrompue. Vérifiez la connexion et les frais ${name} avant de reprendre.`;
}
