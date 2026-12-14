"use node";
import type { Doc } from "../_generated/dataModel";
import type { Drawing } from "../../agent/validate";
import {
  closestRatio, drawingPrompt, imageBlob, imageRatios, planTokenLimit, ProviderError, providerTimeout,
  type DrawingResponse, type PlanResponse, type Reference,
} from "./generation";
import { instructions } from "./prompt";

const root = "https://openrouter.ai/api/v1";

async function request(path: string, key: string, body: object) {
  const response = await fetch(root + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "X-Title": "Trame" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(providerTimeout),
  });
  const result = await response.json().catch(() => null);
  const code = result?.error?.code ?? response.status;
  if (!response.ok || !result || result.error) {
    if (Number(code) === 402)
      throw new ProviderError("Crédits OpenRouter insuffisants. Rechargez votre compte avant de reprendre.");
    if (Number(code) === 401)
      throw new ProviderError("Clé refusée. Reconnectez OpenRouter dans les paramètres.");
    if (Number(code) === 429)
      throw new ProviderError("Limite OpenRouter atteinte. Réessayez dans quelques instants.");
    if (Number(code) === 403)
      throw new ProviderError("Demande refusée par le fournisseur. Vérifiez le contenu et vos paramètres.");
    if (Number(code) === 400)
      throw new ProviderError("OpenRouter a refusé le format de la requête (400).");
    throw new ProviderError("Le fournisseur n’a pas traité la demande (" + code + ").");
  }
  const value = result.usage?.cost;
  const cost: number | undefined = typeof value === "number" && Number.isFinite(value) ? value : undefined;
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

export async function planRequest(key: string, model: string, text: string, references: Reference[]): Promise<PlanResponse> {
  const { result, cost } = await request("/chat/completions", key, {
    model,
    max_tokens: planTokenLimit,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: instructions },
      {
        role: "user",
        content: [
          { type: "text", text },
          ...references.flatMap((r) => [
            { type: "text", text: r.label },
            { type: "image_url", image_url: { url: dataUrl(r) } },
          ]),
        ],
      },
    ],
  });
  return { content: result.choices?.[0]?.message?.content, cost };
}

export async function draw(key: string, turn: Turn, drawing: Drawing, references: Reference[]): Promise<DrawingResponse> {
  const model = turn.settings.imageModel;
  const { result, cost } = await request("/images", key, {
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
  return { blob: imageBlob(result.data?.[0]?.b64_json), cost };
}
