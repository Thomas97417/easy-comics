"use node";
import { limitedBlob } from "../../storage/image";
import { isRouterOutput, pollingUrl } from "../../storage/routerUrls";
import type { FinishInfo } from "@tanstack/ai";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { action } from "../_generated/server";
import { imageModels } from "../../agent/models";
import type { Drawing } from "../../agent/validate";
import {
  closestRatio, drawingPrompt, imageRatios, PlanFormatError, ProviderError, providerTimeout, UnreadablePlanError,
  type DrawingResponse, type Reference,
} from "./generation";
import { openRouterError } from "./routerErrors";
import { unseal } from "./vault";

const root = "https://openrouter.ai/api/v1";

export const balance = action({
  args: {},
  handler: async (ctx): Promise<{ remaining: number; grants?: number } | null> => {
    const key = await ctx.runMutation(internal.agent.keys.forOpenRouterBalance, {});
    if (!key) return null;
    try {
      const response = await fetch(root + "/credits", {
        headers: { Authorization: "Bearer " + unseal(key.ownerId, key.sealed) },
        signal: AbortSignal.timeout(7000),
        redirect: "error",
      });
      if (!response.ok) return null;
      const { data } = await response.json();
      const remaining = remainingCredits(data?.total_credits, data?.total_usage);
      if (remaining === undefined) return null;
      // Grants can expire or be restricted to specific models. Keep them separate.
      const grants = remainingCredits(data.grant_credits, data.grant_usage);
      return { remaining, grants };
    } catch {
      return null;
    }
  },
});

function remainingCredits(credits: unknown, usage: unknown) {
  if (typeof credits !== "number" || typeof usage !== "number") return;
  const remaining = credits - usage;
  if (Number.isFinite(remaining)) return remaining;
}

// A short introductory line is allowed only before one JSON object or fence.
export function withoutPlanIntro(content: string) {
  return content.trim().replace(/^[^{}\[\]`\r\n]{1,240}:\s*\n(?=\s*(?:\{|```))/u, "").trim();
}

// Only parse the final assistant turn. Partial text and tool arguments are never plans.
export function readRouterPlan({ content, finishReason }: Pick<FinishInfo, "content" | "finishReason">, summary = false): unknown {
  if (finishReason === "content_filter") throw new ProviderError("Réponse bloquée par le fournisseur.");
  if (finishReason === "length") throw new PlanFormatError("Réponse incomplète. Le modèle a atteint sa limite de longueur.");
  if (finishReason !== "stop") throw new ProviderError("Réponse incomplète. Le modèle s’est arrêté avant de terminer la proposition.");
  try {
    // Allow a short introductory line, never extract one candidate from several
    // objects or repair a truncated answer. The full plan still needs validation.
    const answer = withoutPlanIntro(content);
    const fenced = /^```(?:json)?\s*\n([\s\S]*?)\n```$/i.exec(answer);
    return JSON.parse(fenced?.[1] ?? answer);
  } catch {
    // A verified tool batch can stand on its own. Only accept ordinary prose
    // as its caption, never turn partial JSON, tool arguments or markup into actions.
    const text = typeof content === "string" ? content.trim() : "";
    if (summary && text.length <= 4000 && /^\p{L}/u.test(text) && !/[{}\[\]`<>]/u.test(text))
      return { message: text, commands: [] };
    throw new UnreadablePlanError("Réponse JSON illisible ou incomplète. Réessayez la demande.");
  }
}

// L’API synchrone peut renvoyer du Base64 même avec response_format=url.
// Un seul POST facturable. Les lectures suivantes consultent la même tâche.
async function imageRequest(key: string, body: object): Promise<DrawingResponse> {
  const jobs = root + "/images/jobs";
  const signal = AbortSignal.timeout(providerTimeout);
  const headers = { Authorization: "Bearer " + key, "Content-Type": "application/json", "X-Title": "Trame" };
  let poll: string | null = null;
  let delay = 0;
  while (true) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    const response = await fetch(poll ?? jobs, {
      method: poll ? "GET" : "POST", headers, body: poll ? undefined : JSON.stringify(body), signal, redirect: "error",
    });
    const payload = await limitedBlob(response, 64 * 1024);
    const result = payload && await new Response(payload).json().catch(() => null);
    const value = result?.usage?.cost;
    const cost = typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
    if (!response.ok || !result || result.error || result.status === "failed") {
      const code = response.ok ? Number(result?.error?.code) || 502 : response.status;
      if (poll && !response.ok) {
        throw new ProviderError("Suivi de l’illustration interrompu. Vérifiez la facturation avant de reprendre.", cost);
      }
      throw openRouterError(code, cost, JSON.stringify(result?.error));
    }
    if (result.status === "completed") {
      const url = Array.isArray(result.urls) && result.urls[0];
      if (!isRouterOutput(url)) throw new ProviderError("Lien de l’illustration absent ou invalide.", cost);
      return { url, cost };
    }
    if (result.status !== "pending" && result.status !== "in_progress") {
      throw new ProviderError("Réponse de génération illisible.", cost);
    }
    if (!poll) {
      poll = pollingUrl(result.polling_url, result.id ?? result.generation_id);
      if (!poll) throw new ProviderError("Lien de suivi de génération invalide.", cost);
    } else {
      delay = Math.min(delay + 1000, 3000);
    }
  }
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

function imageInput(reference: Reference) {
  return { type: "image_url", image_url: { url: reference.url } };
}

export async function draw(key: string, turn: Turn, drawing: Drawing, references: Reference[]): Promise<DrawingResponse> {
  const { model } = imageModels[turn.settings.imageModel as keyof typeof imageModels];
  return imageRequest(key, {
    model,
    n: 1,
    // GPT Image takes a quality tier instead of a resolution. Keep both Seedream versions at 2K.
    ...(model.startsWith("openai/gpt-image-")
      ? { quality: "medium" }
      : { resolution: model.startsWith("bytedance-seed/") ? "2K" : "1K" }),
    aspect_ratio: closestRatio(drawing.aspect, imageRatios),
    prompt: drawingPrompt(turn, drawing, references),
    ...(references.length && {
      input_references: references.map(imageInput),
    }),
    response_format: "url",
  });
}
