"use node";
import sharp from "sharp";
import { z } from "zod";
import { contextSchema, type AgentContext } from "../../agent/commands";
import { maxNarrativePreviews, narrativeTargets } from "../../agent/narrative";
import { validatePlan, type Drawing } from "../../agent/validate";
import { PlanIssue } from "../../agent/layer-validation";
import type { Doc, Id } from "../_generated/dataModel";

export const providerTimeout = 220_000;
export const planTokenLimit = 16_000;
export const imageRatios = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"] as const;

export type Reference = { page?: boolean; file?: Id<"agentFiles">; label: string; mimeType: string; base64: string };
export async function previewReference(blob: Blob, label: string, size: number): Promise<Reference> {
  const jpeg = await sharp(Buffer.from(await blob.arrayBuffer()), { limitInputPixels: 40000000 })
    .rotate().resize(size, size, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer();
  return { label, mimeType: "image/jpeg", base64: jpeg.toString("base64") };
}

export function inlineImage(reference: Reference) {
  return {
    type: "image",
    source: { type: "data", value: reference.base64, mimeType: reference.mimeType },
  } as const;
}

export type DrawingResponse = { base64: unknown; cost?: number };

export class ProviderError extends Error {
  constructor(message: string, readonly cost?: number, readonly status?: number) {
    super(message);
  }
}

// Only an invalid completion may be corrected inside the planning budget.
// Never replay a payment, network failure, cancellation or content refusal.
export class PlanFormatError extends ProviderError {
  constructor(message: string, readonly reason: PlanIssue["reason"] | "format" | "fields" | "phase" | "scope" = "format") {
    super(message);
  }
}

export function planningInput(turn: Doc<"agentTurns">, history: unknown) {
  const context = contextSchema.parse(JSON.parse(turn.context));
  const annotated = new Set(turn.annotations?.flatMap(({ studio }) =>
    studio?.layerId && !studio.ui ? [studio.layerId] : []));
  for (const source of turn.sources) annotated.add(source.layerId);
  const text = JSON.stringify({
    history,
    readProject: {
      ...context,
      layers: context.layers.map((layer) => {
        if (context.selection.includes(layer.id) || (!layer.locked && annotated.has(layer.id))) return layer;
        const { id, kind, name, locked, parent, frameId, hidden, bounds, overflow } = layer;
        return { id, kind, name, locked, parent, frameId, hidden, bounds, overflow,
          pattern: layer.effect?.pattern, onomatopoeia: layer.sound ? true : undefined,
          bubbleShape: layer.bubbleStyle?.shape, outline: layer.bubbleStyle?.outline,
          polygon: layer.polygon, font: layer.font, text: locked ? undefined : layer.text };
      }),
    },
    cards: turn.cards.map(({ kind, name, description }) => ({ kind, name, description })),
    storyGuide: turn.storyGuide,
    narrativeMemory: turn.narrative?.length ? {
      pages: turn.narrative.map(({ page, pageId, excerpt, illustrated, summary, corrected, preview }, index, pages) => ({
        page, pageId, illustrated, summary, corrected, hasPreview: !!preview,
        excerpt: !summary || preview || index >= pages.length - maxNarrativePreviews ? excerpt : undefined,
      })),
      toSummarize: narrativeTargets(turn.narrative),
    } : undefined,
    request: turn.text,
    annotations: turn.annotations,
  });
  return { context, text };
}

// Strict providers represent absent optional fields by null, including inside command unions.
// All required fields still pass through the original strict schema and domain checks.
export function omitNullFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(omitNullFields);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).flatMap(([key, item]) =>
    item === null ? [] : [[key, omitNullFields(item)]],
  ));
}

export function checkPlan(
  content: unknown,
  context: AgentContext,
  mode: "final" | "simulation" = "final",
) {
  try {
    return validatePlan(omitNullFields(content), context);
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    if (mode === "simulation" && error instanceof z.ZodError) {
      const fields = error.issues.slice(0, 4).map((issue) => issue.path.join(".") || "plan");
      throw new PlanFormatError(`Vérifie les paramètres ${fields.join(", ")} et leurs limites dans le schéma.`, "fields");
    }
    if (error instanceof Error && !(error instanceof z.ZodError || error instanceof TypeError || error instanceof SyntaxError)) {
      if (mode === "simulation") throw new PlanFormatError(error.message, error instanceof PlanIssue ? error.reason : "invalid");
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
