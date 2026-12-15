"use node";
import type { FinishInfo } from "@tanstack/ai";
import type { Doc } from "../_generated/dataModel";
import type { Drawing } from "../../agent/validate";
import {
  closestRatio, drawingPrompt, imageRatios, planTokenLimit, ProviderError, providerTimeout,
  type DrawingResponse, type Reference,
} from "./generation";
import type { Publish } from "./progress";
import { openRouterError } from "./routerErrors";

const root = "https://openrouter.ai/api/v1";

// Only parse the final assistant turn. Partial text and tool arguments are never plans.
export function readRouterPlan({ content, finishReason }: Pick<FinishInfo, "content" | "finishReason">): unknown {
  if (finishReason === "content_filter") throw new ProviderError("Réponse bloquée par le fournisseur.");
  if (finishReason !== "stop") throw new ProviderError("Réponse incomplète. Réduisez le nombre de cases.");
  try {
    // A tool-enabled model may wrap its entire answer in a Markdown code fence.
    const fenced = /^\s*```(?:json)?\s*\n([\s\S]*?)\n```\s*$/i.exec(content);
    return JSON.parse(fenced?.[1] ?? content);
  } catch {
    throw new ProviderError("Réponse JSON illisible ou incomplète. Réessayez la demande.");
  }
}

async function request(path: "/images" | "/chat/completions", key: string, body: object,
  onUsage?: (cost?: number, tokens?: number) => Promise<void>) {
  const response = await fetch(root + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "X-Title": "Trame" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(providerTimeout),
  });
  const result = await response.json().catch(() => null);
  const value = result?.usage?.cost;
  const cost = typeof value === "number" && Number.isFinite(value) ? value : undefined;
  const tokens = result?.usage?.total_tokens;
  if (result?.usage) await onUsage?.(cost, Number.isSafeInteger(tokens) && tokens > 0 ? tokens : 0);
  const error = result?.error ?? result?.choices?.[0]?.error;
  if (!response.ok || !result || error) {
    const code = response.ok ? Number(error?.code) || 502 : response.status;
    throw openRouterError(code, cost, JSON.stringify(error));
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

// On an explicit retry after a rejected chat, use the original single-request
// protocol. The same role, narrative notes and command checks still apply.
export async function compatiblePlan(
  key: string, turn: Turn, model: string, system: string, text: string, references: Reference[], publish: Publish,
) {
  async function report(cost?: number, tokens = 0) {
    const active = await publish({
      activity: ["Préparation en mode compatible"], partial: "", calls: (turn.calls ?? 0) + 1,
      spent: turn.spent + (cost ?? 0), tokens: (turn.tokens ?? 0) + tokens,
      costKnown: turn.costKnown && cost !== undefined,
    });
    if (!active) throw new ProviderError("Demande interrompue.");
  }
  await report();
  const { result } = await request("/chat/completions", key, {
    model, max_tokens: planTokenLimit, response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: [
        { type: "text", text },
        ...references.flatMap((ref) => [
          { type: "text", text: ref.label },
          { type: "image_url", image_url: { url: dataUrl(ref) } },
        ]),
      ] },
    ],
  }, report);
  const choice = result.choices?.[0];
  return readRouterPlan({ content: choice?.message?.content, finishReason: choice?.finish_reason });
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
  return { base64: result.data?.[0]?.b64_json, cost };
}
