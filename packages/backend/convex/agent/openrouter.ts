"use node";
import { z } from "zod";
import type { Doc } from "../_generated/dataModel";
import { contextSchema, planSchema } from "../../agent/commands";
import { validatePlan, type Drawing } from "../../agent/validate";
import { instructions } from "./prompt";

const root = "https://openrouter.ai/api/v1";
export class ProviderError extends Error {}

async function request(path: string, key: string, body: object) {
  const response = await fetch(root + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "X-Title": "Easy Comics" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(220_000),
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

const schema = z.toJSONSchema(planSchema, {
  target: "draft-7",
  override({ jsonSchema }) {
    if (jsonSchema.const !== undefined) {
      jsonSchema.enum = [jsonSchema.const];
      delete jsonSchema.const;
    }
    if (jsonSchema.oneOf) {
      jsonSchema.anyOf = jsonSchema.oneOf;
      delete jsonSchema.oneOf;
    }
  },
});
delete schema.$schema;
type Turn = Doc<"agentTurns">;
export type Reference = { label: string; url: string };

export async function planRequest(key: string, turn: Turn, history: unknown, references: Reference[]) {
  const context = contextSchema.parse(JSON.parse(turn.context));
  const { result, cost } = await request("/chat/completions", key, {
    model: turn.settings.chatModel,
    max_tokens: 16000,
    response_format: { type: "json_schema", json_schema: { name: "comic_plan", schema } },
    messages: [
      { role: "system", content: instructions },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: JSON.stringify({
              history,
              readProject: context,
              cards: turn.cards.map(({ image, ...card }) => card),
              request: turn.text,
            }),
          },
          ...references.flatMap((r) => [
            { type: "text", text: r.label },
            { type: "image_url", image_url: { url: r.url } },
          ]),
        ],
      },
    ],
  });
  try {
    const { plan, drawings } = validatePlan(JSON.parse(result.choices[0].message.content), context);
    if (drawings.some((d) => d.edit && !turn.sources.some((s) => s.layerId === d.id))) {
      throw new ProviderError(
        "Sélectionnez au maximum quatre images à retoucher et envoyez une nouvelle demande.",
      );
    }
    const imagePrice = drawings.length ? await pricePerImage(turn.settings.imageModel) : undefined;
    return { plan: JSON.stringify(plan), cost, imagePrice };
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    if (
      error instanceof Error &&
      !(error instanceof z.ZodError) &&
      !(error instanceof TypeError) &&
      !(error instanceof SyntaxError)
    )
      throw new ProviderError(error.message);
    throw new ProviderError(
      "Le découpage est illisible ou incomplet. Reformulez la demande ou réduisez le nombre de cases.",
    );
  }
}

function closestRatio(aspect: number) {
  const ratios = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"];
  function distance(ratio: string) {
    const [w, h] = ratio.split(":").map(Number);
    return Math.abs(Math.log(w / h / aspect));
  }
  return ratios.sort((a, b) => distance(a) - distance(b))[0];
}

export async function draw(key: string, turn: Turn, drawing: Drawing, references: Reference[]) {
  const { result, cost } = await request("/images", key, {
    model: turn.settings.imageModel,
    n: 1,
    resolution: "1K",
    aspect_ratio: closestRatio(drawing.aspect),
    prompt: [
      "Une seule illustration de bande dessinée, sans cadre, texte, bulles ni lettrage.",
      drawing.edit ? "Retouche la première image de référence." : "",
      ...turn.cards.map((c) => c.name + " : " + c.description),
      ...references.map((r, i) => "Référence " + (i + 1) + " : " + r.label),
      drawing.prompt,
    ].join("\n"),
    ...(references.length && {
      input_references: references.map((r) => ({ type: "image_url", image_url: { url: r.url } })),
    }),
    response_format: "b64_json",
  });
  const base64 = result.data?.[0]?.b64_json;
  if (!base64 || typeof base64 !== "string" || base64.length > 16_000_000)
    throw new ProviderError("Image absente ou trop volumineuse.");
  const bytes = Buffer.from(base64, "base64");
  const type =
    bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
      ? "image/png"
      : bytes.subarray(0, 3).toString("hex") === "ffd8ff"
        ? "image/jpeg"
        : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
          ? "image/webp"
          : null;
  if (!type) throw new ProviderError("Format d’image non pris en charge.");
  return { blob: new Blob([new Uint8Array(bytes)], { type }), cost };
}
