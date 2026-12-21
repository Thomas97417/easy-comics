"use node";
import { openaiRatios, type DirectDrawing } from "../../storage/directRequest";
import { imageModels, providerNames, type DirectProvider } from "../../agent/models";
import type { Drawing } from "../../agent/validate";
import type { Doc } from "../_generated/dataModel";
import {
  closestRatio, drawingPrompt, imageRatios, ProviderError, providerTimeout,
  type Reference,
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

export function drawingRequest(apiKey: string, turn: Doc<"agentTurns">, drawing: Drawing, references: Reference[]): DirectDrawing {
  const id = turn.settings.imageModel;
  const model = imageModels[id as keyof typeof imageModels];
  if (!model || (model.provider !== "gemini" && model.provider !== "openai")) {
    throw new ProviderError("Modèle d’illustration indisponible.");
  }
  return {
    apiKey, model: id, prompt: drawingPrompt(turn, drawing, references),
    aspect: closestRatio(drawing.aspect, model.provider === "openai" ? openaiRatios : imageRatios),
    references: references.map(({ url, mimeType }) => ({ url, mimeType })),
  };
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
