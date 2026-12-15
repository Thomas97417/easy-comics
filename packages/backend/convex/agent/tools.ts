"use node";
import { toolDefinition } from "@tanstack/ai";
import sharp from "sharp";
import { z } from "zod";
import type { AgentContext } from "../../agent/commands";
import type { Doc } from "../_generated/dataModel";
import { checkPlan, inlineImage, ProviderError, type Reference } from "./generation";
import { layoutTool, measureText } from "./layoutTools";
import type { providerSchema } from "./planSchema";

const id = z.string().min(1).max(100);
const percent = z.number().min(0).max(100);

function previewTool(pages: Reference[]) {
  return toolDefinition({
    name: "getPagePreview",
    description: "Agrandit une zone d’une page de référence jointe. Numéro à partir de 1, rectangle en pourcentages depuis le coin supérieur gauche.",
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
  turn: Pick<Doc<"agentTurns">, "sources" | "settings">,
  references: Reference[],
  schema: ReturnType<typeof providerSchema>,
) {
  const { active, layers, selection } = context;
  const pages = references.filter((r) => r.page);
  const selected = layers.filter((layer) => selection.includes(layer.id));
  const offset = z.number().int().min(0).max(600);
  return [
    toolDefinition({
      name: "inspectPage",
      description: "Lit les dimensions d’une planche. Sur la planche active, lit aussi les calques avec leur texte, par lots de 12 (offset initial 0).",
      inputSchema: z.strictObject({ pageId: id, offset }),
    }).server(({ pageId, offset }) => {
      const page = context.pages.find((p) => p.id === pageId);
      if (!page) return { error: "Planche inconnue." };
      if (pageId !== active) return { page, details: "Ouvrir cette planche pour accéder à ses calques." };
      return { page, count: layers.length, layers: layers.slice(offset, offset + 12) };
    }),
    toolDefinition({
      name: "inspectLayer",
      description: "Lit les propriétés disponibles d’un calque de la page active et vérifie s’il est modifiable.",
      inputSchema: z.strictObject({ id }),
    }).server(({ id }) => {
      const layer = layers.find((item) => item.id === id);
      return layer ? { layer, editable: !layer.locked && selection.includes(id) } : { error: "Calque inconnu." };
    }),
    toolDefinition({
      name: "inspectSelection",
      description: "Lit les calques sélectionnés, leurs verrous et les images retouchables, par lots de 12 (offset initial 0).",
      inputSchema: z.strictObject({ offset }),
    }).server(({ offset }) => ({
      count: selected.length,
      layers: selected.slice(offset, offset + 12),
      editableImages: turn.sources.map((s) => s.layerId).filter((id) =>
        selected.some((layer) => layer.id === id && !layer.locked)),
    })),
    ...(pages.length ? [previewTool(pages)] : []),
    measureText,
    layoutTool(context),
    toolDefinition({
      name: "proposeChanges",
      description: "Vérifie à blanc un plan complexe avant la réponse finale. Ne modifie rien et ne lance aucune image. Corrige les erreurs puis fournis le plan complet.",
      inputSchema: schema,
    }).server((candidate) => {
      try {
        const { plan, drawings } = checkPlan(candidate, context, turn);
        return { valid: true, commands: plan.commands.length, images: drawings.length };
      } catch (error) {
        return { valid: false, error: error instanceof ProviderError ? error.message : "Plan invalide." };
      }
    }),
  ];
}
