"use node";
import { toolDefinition, type ModelMessage } from "@tanstack/ai";
import { z } from "zod";
import { effectGuide } from "../../agent/graphics";
import { soundGuide } from "../../agent/sound-guide";
import { shapes } from "../../panel-shapes";
import { bubbles } from "../../agent/bubbles";
import { fonts } from "../../agent/font-guide";
import { templateHandles } from "../../manga-outline";
import type { AgentContext } from "../../agent/commands";
import { pagePresets } from "../../agent/pages";
import { lockedLayerIds } from "../../agent/validate";
import { frameGuide } from "../../agent/composition";
import { cutPresets, newFrameIds } from "../../agent/cuts";
import type { Doc } from "../_generated/dataModel";
import { checkPlan, imagePart, ProviderError, type Reference } from "./generation";
import { layoutTool, measureText } from "./layoutTools";
import { chapterTools } from "./chapterTools";
import { storyTools, type Boards } from "./storyTools";
import type { providerSchema } from "./planSchema";

const id = z.string().min(1).max(100);
const percent = z.number().min(0).max(100);
const preview = z.strictObject({
  page: z.number().int().min(1),
  x: percent, y: percent, width: percent.min(1), height: percent.min(1),
});

function previewTool(pages: Reference[]) {
  return toolDefinition({
    name: "getPagePreview",
    description: "Agrandit une zone d'une planche fournie. Utilise le numéro getPagePreview ou l'ordre des planches à partir de 1. Rectangle en pourcentages depuis le coin supérieur gauche.",
    inputSchema: preview.extend({ page: preview.shape.page.max(pages.length) }),
  }).server(({ page, x, y, width, height }) => {
    if (!pages[page - 1]?.zoom || x + width > 100 || y + height > 100) return { error: "Zone indisponible." };
    return { page, x, y, width, height };
  });
}

// Keep validated crop coordinates across workers. Only the outgoing request
// should contain signed URLs, which expire during long tool sequences.
export async function toolMessages(history: ModelMessage[], pages: Reference[]): Promise<ModelMessage[]> {
  const previews = new Set<string>();
  return Promise.all(history.map(async message => {
    for (const call of message.toolCalls ?? []) {
      if (call.function.name === "getPagePreview") previews.add(call.id);
    }
    if (message.role !== "tool" || !message.toolCallId || !previews.has(message.toolCallId)
      || typeof message.content !== "string") return message;
    try {
      const parsed = preview.safeParse(JSON.parse(message.content));
      if (!parsed.success) return message;
      const { page, ...crop } = parsed.data;
      const input = pages[page - 1];
      const url = await input?.zoom?.(crop);
      if (url) return { ...message, content: [{ type: "text" as const, content: input.label }, imagePart({ url, mimeType: "image/jpeg" })] };
    } catch {
      // The agent can still answer using the full page.
    }
    return { ...message, content: JSON.stringify({ error: "Aperçu indisponible." }) };
  }));
}

export function studioTools(
  context: AgentContext,
  turn: Pick<Doc<"agentTurns">, "narrative" | "cards" | "storyGuide" | "workspace" | "storyProposals">,
  references: Reference[],
  schema?: ReturnType<typeof providerSchema>,
  writing?: { boards: Boards; drafts: NonNullable<Doc<"agentTurns">["storyProposals"]> },
) {
  const { active, layers, selection } = context;
  const pages = references.filter((r) => r.page);
  const selected = layers.filter((layer) => selection.includes(layer.id));
  const protectedIds = lockedLayerIds(layers);
  const offset = z.number().int().min(0).max(600);
  return [
    ...chapterTools(context, turn, pages),
    ...(writing ? storyTools(context, turn, writing.boards, writing.drafts) : []),
    toolDefinition({
      name: "getStudioPresets",
      description: "Consulte les modèles de bulles, formats de planche, rythmes webtoon, formes, coupes, effets et onomatopées de l’atelier. La catégorie fonts décrit chaque police et ses usages selon l’ambiance, l’émotion, la voix du personnage et le style de BD.",
      inputSchema: z.strictObject({ category: z.enum(["pages", "bubbles", "fonts", "shapes", "cuts", "effects", "sounds"]) }),
    }).server(({ category }) => {
      if (category === "pages") return pagePresets(context.webtoon);
      if (category === "bubbles") return { bubbles };
      if (category === "fonts") return { fonts };
      if (category === "shapes") return { shapes };
      if (category === "cuts") return cutPresets;
      if (category === "sounds") return { presets: soundGuide };
      return { effects: effectGuide };
    }),
    toolDefinition({
      name: "inspectPage",
      description: "Lit les dimensions, le papier, la marge, les réglages webtoon et la mémoire narrative. Sur la page active, lit aussi les calques avec leur texte, par lots de 12 (offset initial 0).",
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
      description: "Lit les réglages complets du calque, ses verrous et la pile de sa case, du premier plan au fond.",
      inputSchema: z.strictObject({ id }),
    }).server(({ id }) => {
      const layer = layers.find((item) => item.id === id);
      if (!layer) return { error: "Calque inconnu." };
      const mask = layers.find((item) => item.frameId && (item.id === layer.parent || item.id === id));
      const children = mask && layers.filter((item) => item.parent === mask.id && item.id !== mask.frameId).reverse();
      const panel = mask && children && {
        panelId: mask.frameId,
        editable: !protectedIds.has(mask.id),
        frontToBack: [...children.filter((item) => item.overflow), ...children.filter((item) => !item.overflow)]
          .map((item) => item.id),
      };
      const style = layer.bubbleStyle;
      const mangaPoints = style?.shape === "manga" && !style.mangaPoints
        ? templateHandles({ x: 0, y: 0, width: 1, height: 1 }, style.relief)
          .map(({ x, y }) => ({ x: Number(x.toFixed(5)), y: Number(y.toFixed(5)) }))
        : undefined;
      return { layer, editable: !protectedIds.has(id), panel, templatePoints: mangaPoints };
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
      description: "Vérifie à blanc un plan complexe et renvoie les positions des cases après découpe. Ne modifie rien et ne lance aucune image. Corrige les erreurs puis fournis le plan complet." +
        (schema ? "" : " Passe dans plan une chaîne JSON contenant message et commands, sans memory."),
      // Avoid compiling the full command union as a Gemini function declaration on OpenRouter.
      inputSchema: schema ?? z.strictObject({ plan: z.string() }),
    }).server((candidate) => {
      try {
        const content = !schema && "plan" in candidate ? JSON.parse(candidate.plan) : candidate;
        const { plan, drawings } = checkPlan(content, context, "simulation");
        const pieces = new Set(plan.commands.flatMap(c => c.tool === "cutPanel" ? [c.id, ...newFrameIds(c)] : []));
        return {
          valid: true, commands: plan.commands.length, images: drawings.length,
          ...(pieces.size && { frames: frameGuide(plan, context).filter(frame => pieces.has(frame.id)).slice(0, 64) }),
        };
      } catch (error) {
        return { valid: false, error: error instanceof ProviderError ? error.message : "Plan invalide." };
      }
    }),
  ];
}
