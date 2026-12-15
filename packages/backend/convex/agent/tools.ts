"use node";
import { toolDefinition } from "@tanstack/ai";
import sharp from "sharp";
import { z } from "zod";
import type { AgentContext } from "../../agent/commands";
import { lockedLayerIds } from "../../agent/validate";
import type { Doc } from "../_generated/dataModel";
import { checkPlan, inlineImage, ProviderError, type Reference } from "./generation";
import { layoutTool, measureText } from "./layoutTools";
import type { providerSchema } from "./planSchema";

const id = z.string().min(1).max(100);
const percent = z.number().min(0).max(100);

function previewTool(pages: Reference[]) {
  return toolDefinition({
    name: "getPagePreview",
    description: "Agrandit une zone d'une planche fournie. Utilise le numéro getPagePreview ou l'ordre des planches à partir de 1. Rectangle en pourcentages depuis le coin supérieur gauche.",
    inputSchema: z.strictObject({
      page: z.number().int().min(1).max(pages.length),
      x: percent, y: percent, width: percent.min(1), height: percent.min(1),
    }),
  }).server(async ({ page, x, y, width, height }) => {
    const input = pages[page - 1];
    if (!input || x + width > 100 || y + height > 100) return { error: "Zone indisponible." };
    try {
      const image = sharp(Buffer.from(input.base64, "base64"), { limitInputPixels: 4_000_000 });
      const { width: w, height: h } = await image.metadata();
      const crop = await image.extract({
        left: Math.floor(w * x / 100), top: Math.floor(h * y / 100),
        width: Math.max(1, Math.floor(w * width / 100)), height: Math.max(1, Math.floor(h * height / 100)),
      }).resize({ width: 768, height: 768, fit: "inside" }).jpeg().toBuffer();
      return [
        { type: "text", content: input.label },
        inlineImage({ label: input.label, mimeType: "image/jpeg", base64: crop.toString("base64") }),
      ];
    } catch {
      return { error: "Aperçu indisponible." };
    }
  });
}

export function studioTools(
  context: AgentContext,
  turn: Pick<Doc<"agentTurns">, "settings" | "narrative">,
  references: Reference[],
  schema?: ReturnType<typeof providerSchema>,
) {
  const { active, layers, selection } = context;
  const pages = references.filter((r) => r.page);
  const selected = layers.filter((layer) => selection.includes(layer.id));
  const protectedIds = lockedLayerIds(layers);
  const offset = z.number().int().min(0).max(600);
  return [
    toolDefinition({
      name: "inspectPage",
      description: "Lit les dimensions et la mémoire narrative d'une planche. Sur la planche active, lit aussi les calques avec leur texte, par lots de 12 (offset initial 0).",
      inputSchema: z.strictObject({ pageId: id, offset }),
    }).server(({ pageId, offset }) => {
      const page = context.pages.find((p) => p.id === pageId);
      if (!page) return { error: "Planche inconnue." };
      if (pageId !== active) {
        const entry = turn.narrative?.find((p) => p.pageId === pageId);
        return entry ? { page, summary: entry.summary, excerpt: entry.excerpt, readOnly: true }
          : { page, details: "Ouvrir cette planche pour accéder à ses calques." };
      }
      return { page, count: layers.length, layers: layers.slice(offset, offset + 12) };
    }),
    toolDefinition({
      name: "inspectLayer",
      description: "Lit les propriétés disponibles d’un calque de la page active et vérifie s’il est modifiable.",
      inputSchema: z.strictObject({ id }),
    }).server(({ id }) => {
      const layer = layers.find((item) => item.id === id);
      return layer ? { layer, editable: !protectedIds.has(id) } : { error: "Calque inconnu." };
    }),
    toolDefinition({
      name: "inspectSelection",
      description: "Lit la sélection facultative par lots de 12 (offset initial 0) et liste toutes les images retouchables de la planche.",
      inputSchema: z.strictObject({ offset }),
    }).server(({ offset }) => ({
      count: selected.length,
      layers: selected.slice(offset, offset + 12),
      editableImages: layers.filter((l) => l.kind === "image" && !protectedIds.has(l.id)).map((l) => l.id),
    })),
    ...(pages.length ? [previewTool(pages)] : []),
    measureText,
    layoutTool(context),
    toolDefinition({
      name: "proposeChanges",
      description: "Vérifie à blanc un plan complexe avant la réponse finale. Ne modifie rien et ne lance aucune image. Corrige les erreurs puis fournis le plan complet." +
        (schema ? "" : " Passe dans plan une chaîne JSON contenant message et commands, sans memory."),
      // Avoid compiling the full command union as a Gemini function declaration on OpenRouter.
      inputSchema: schema ?? z.strictObject({ plan: z.string() }),
    }).server((candidate) => {
      try {
        const content = !schema && "plan" in candidate ? JSON.parse(candidate.plan) : candidate;
        const { plan, drawings } = checkPlan(content, context, turn);
        return { valid: true, commands: plan.commands.length, images: drawings.length };
      } catch (error) {
        return { valid: false, error: error instanceof ProviderError ? error.message : "Plan invalide." };
      }
    }),
  ];
}
