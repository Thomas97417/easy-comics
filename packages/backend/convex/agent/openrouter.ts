"use node";
import type { Doc } from "../_generated/dataModel";
import type { Drawing } from "../../agent/validate";
import {
  closestRatio, drawingPrompt, imageRatios, ProviderError, providerTimeout,
  type DrawingResponse, type Reference,
} from "./generation";

const root = "https://openrouter.ai/api/v1";

export function openRouterError(code: number, cost?: number) {
  const messages: Record<number, string> = {
    400: "OpenRouter a refusé le format de la requête (400).",
    401: "Clé refusée. Reconnectez OpenRouter dans les paramètres.",
    402: "Crédits OpenRouter insuffisants. Rechargez votre compte avant de reprendre.",
    403: "Demande refusée par le fournisseur. Vérifiez le contenu et vos paramètres.",
    429: "Limite OpenRouter atteinte. Réessayez dans quelques instants.",
  };
  return new ProviderError(messages[code] ?? "Le fournisseur n’a pas traité la demande (" + code + ").", cost);
}

async function imageRequest(key: string, body: object) {
  const response = await fetch(root + "/images", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "X-Title": "Trame" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(providerTimeout),
  });
  const result = await response.json().catch(() => null);
  const value = result?.usage?.cost;
  const cost = typeof value === "number" && Number.isFinite(value) ? value : undefined;
  if (!response.ok || !result || result.error) {
    throw openRouterError(Number(result?.error?.code ?? response.status), cost);
  }
  return { result, cost };
}

type Price = { billable: string; unit: string; cost_usd: number; variant?: string };
export async function pricePerImage(model: string) {
  try {
    const res = await fetch(root + "/images/models/" + model + "/endpoints", {
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return;
    const { endpoints } = (await res.json()) as { endpoints: { pricing: Price[] }[] };
    const prices = endpoints.map(({ pricing }) => {
      const paid = pricing.filter((p) => p.cost_usd > 0);
      if (paid.length !== 1) return;
      const [price] = paid;
      if (price.billable === "output_image" && price.unit === "image" && !price.variant)
        return price.cost_usd;
    });
    if (prices.every((p) => p === prices[0])) return prices[0];
  } catch {
    // When pricing is unavailable the approval screen explicitly shows a variable price.
  }
}

type Turn = Doc<"agentTurns">;

function dataUrl(reference: Reference) {
  return `data:${reference.mimeType};base64,${reference.base64}`;
}

export async function draw(key: string, turn: Turn, drawing: Drawing, references: Reference[]): Promise<DrawingResponse> {
  const model = turn.settings.imageModel;
  const { result, cost } = await imageRequest(key, {
    model,
    n: 1,
    // Seedream 4.5 requires at least its 2K tier in the provider API.
    resolution: model === "bytedance-seed/seedream-4.5" ? "2K" : "1K",
    aspect_ratio: closestRatio(drawing.aspect, imageRatios),
    prompt: drawingPrompt(turn, drawing, references),
    ...(references.length && {
      input_references: references.map((r) => ({ type: "image_url", image_url: { url: dataUrl(r) } })),
    }),
    response_format: "b64_json",
  });
  return { base64: result.data?.[0]?.b64_json, cost };
}
