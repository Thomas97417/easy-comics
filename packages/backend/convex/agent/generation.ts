"use node";
import { z } from "zod";
import { contextSchema, type AgentContext } from "../../agent/commands";
import { validatePlan, type Drawing } from "../../agent/validate";
import type { Doc } from "../_generated/dataModel";

export const providerTimeout = 220_000;
export const planTokenLimit = 16_000;
export const imageRatios = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"] as const;

export type Reference = { label: string; mimeType: string; base64: string };
export type PlanResponse = { content: unknown; cost?: number };
export type DrawingResponse = { blob: Blob; cost?: number };

export class ProviderError extends Error {}

export function planningInput(turn: Doc<"agentTurns">, history: unknown) {
  const context = contextSchema.parse(JSON.parse(turn.context));
  const text = JSON.stringify({
    history,
    readProject: context,
    cards: turn.cards.map(({ image, ...card }) => card),
    request: turn.text,
  });
  return { context, text };
}

export function checkPlan(content: unknown, context: AgentContext, sources: Doc<"agentTurns">["sources"]) {
  try {
    if (typeof content !== "string") throw new TypeError();
    const checked = validatePlan(JSON.parse(content), context);
    if (checked.drawings.some((drawing) => drawing.edit && !sources.some((source) => source.layerId === drawing.id))) {
      throw new ProviderError("Sélectionnez au maximum quatre images à retoucher et envoyez une nouvelle demande.");
    }
    return checked;
  } catch (error) {
    if (error instanceof Error && !(error instanceof z.ZodError || error instanceof TypeError || error instanceof SyntaxError)) {
      throw new ProviderError(error.message);
    }
    throw new ProviderError("Le découpage est illisible ou incomplet. Reformulez la demande ou réduisez le nombre de cases.");
  }
}

export function drawingPrompt(turn: Doc<"agentTurns">, drawing: Drawing, references: Reference[]) {
  return [
    "Une seule illustration de bande dessinée, sans cadre, texte, bulles ni lettrage.",
    drawing.edit ? "Retouche la première image de référence." : "",
    ...turn.cards.map((card) => card.name + " : " + card.description),
    ...references.map((reference, index) => "Référence " + (index + 1) + " : " + reference.label),
    drawing.prompt,
  ].join("\n");
}

export function closestRatio<T extends string>(aspect: number, ratios: readonly [T, ...T[]]): T {
  function distance(ratio: T) {
    const [width, height] = ratio.split(":").map(Number);
    return Math.abs(Math.log(width / height / aspect));
  }
  return ratios.reduce((best, ratio) => distance(ratio) < distance(best) ? ratio : best);
}

export function imageBlob(base64: unknown): Blob {
  if (!base64 || typeof base64 !== "string" || base64.length > 16_000_000) {
    throw new ProviderError("Image absente ou trop volumineuse.");
  }
  const bytes = Buffer.from(base64, "base64");
  const type = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
    ? "image/png"
    : bytes.subarray(0, 3).toString("hex") === "ffd8ff"
      ? "image/jpeg"
      : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
        ? "image/webp"
        : null;
  if (!type) throw new ProviderError("Format d’image non pris en charge.");
  return new Blob([new Uint8Array(bytes)], { type });
}
