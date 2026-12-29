import { isStoryProposal, type Operation, type PlanningOperation, type PlanningUsage } from "./activity";
import { toolLabels, type AgentContext, type AgentPlan } from "./commands";
import { lockedLayerIds } from "./layer-validation";
import { storyGuideName } from "./cards";
import { sharedReferences } from "./story-references";
import { proposalDetail } from "./proposal-errors";
import type { StoryPlan } from "../story-plan";
import type { Doc } from "../convex/_generated/dataModel";

type Tool = PlanningOperation["tool"];
const categories = new Map([
  ["pages", "Formats de page"], ["bubbles", "Bulles"], ["fonts", "Polices"], ["shapes", "Formes"],
  ["cuts", "Découpes"], ["effects", "Effets"], ["sounds", "Onomatopées"],
]);
const sections = new Map([
  ["series", "Série"], ["chapter", "Chapitre"], ["pages", "Pages et dialogues"], ["guide", storyGuideName],
]);

function count(n: number, label: string) {
  return `${n} ${label}${n > 1 ? "s" : ""}`;
}

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

// A provider can split a Unicode character across two chunks.
export function previewText(value: unknown, limit?: number) {
  return typeof value === "string" ? value.slice(0, limit).replace(/[\uD800-\uDFFF]/gu, "") : "";
}

// Streaming can stop in the middle of any field. Count recognized work in
// progress, never copy a page name, prompt, dialogue or identifier into the log.
export function draftProgress(value: unknown): PlanningUsage["draft"] {
  if (!Array.isArray(value)) return;
  const pages = new Set<string>();
  const totals = new Map<string, number>();
  let kind: NonNullable<PlanningUsage["draft"]>["kind"] = "edit";
  function add(label: string, category: typeof kind, amount = 1) {
    kind = category;
    if (amount) totals.set(label, amount + (totals.get(label) ?? 0));
  }
  for (const item of value.slice(0, 128)) {
    const { tool, pageId, frames } = record(item);
    if (typeof tool !== "string" || !Object.prototype.hasOwnProperty.call(toolLabels, tool)) continue;
    if (typeof pageId === "string" && pageId) pages.add(pageId);
    switch (tool) {
      case "createPage": kind = "layout"; break;
      case "createLayout": add("case", "layout", Array.isArray(frames) ? Math.min(16, frames.length) : 0); break;
      case "cutPanel": add("découpe", "layout"); break;
      case "generateImage": add("scène", "artwork"); break;
      case "editImage": add("retouche", "edit"); break;
      case "addBubble": add("bulle", "lettering"); break;
      case "addText": add("texte", "lettering"); break;
      case "addEffect": add("effet", "graphics"); break;
      case "addSound": add("onomatopée", "graphics"); break;
      default: add("modification", "edit");
    }
  }
  const detail = [...totals].map(([label, n]) => count(n, label));
  if (pages.size) detail.unshift(count(pages.size, "page"));
  if (detail.length) return { kind, detail: detail.join(" · ") };
}

// Keep only indices into the immutable project snapshot, never tool-supplied IDs.
export function toolFocus(tool: Tool, args: unknown, context?: AgentContext) {
  if (!context) return;
  const { pageId, id, boxes } = record(args);
  const page = context.pages.findIndex(p => p.id === (tool === "inspectPage" ? pageId : context.active));
  if (page < 0) return;
  if (tool === "inspectPage") return { page, layers: [] };
  const ids = tool === "inspectLayer" ? [id] : tool === "inspectSelection" ? context.selection :
    tool === "validateLayout" && Array.isArray(boxes) ? boxes.slice(0, 64).map(box => record(box).id) : [];
  const selected = new Set(ids);
  const layers = context.layers.flatMap((layer, i) => selected.has(layer.id) ? [i] : []);
  if (layers.length) return { page, layers };
}

export function layoutFocus(value: unknown, context?: AgentContext) {
  const { overlaps, outside } = record(value);
  if (!context || !Array.isArray(overlaps) || !Array.isArray(outside)) return;
  const conflicts = new Set([...overlaps.flat(), ...outside]);
  if (!conflicts.size) return;
  const page = context.pages.findIndex(p => p.id === context.active);
  const layers = context.layers.flatMap((layer, i) => conflicts.has(layer.id) ? [i] : []);
  if (page >= 0) return { page, layers };
}

export function traceLocations(operations?: Operation[], context?: AgentContext) {
  if (!context || !operations?.some(op => "focus" in op && op.focus)) return;
  return operations.map(op => {
    if (!("focus" in op) || !op.focus) return null;
    const pageId = context.pages[op.focus.page]?.id;
    const layerIds = op.focus.layers.flatMap(i => context.layers[i]?.id ?? []);
    return pageId ? { pageId, layerIds } : null;
  });
}

export function proposalScope(tool: string, args: unknown) {
  const { scope } = record(args);
  if (tool === "proposeSeries") return "collection";
  if (tool === "proposeReferences") return "references";
  if (tool === "proposeStoryChanges" && (scope === "chapter" || scope === "series")) return scope;
}

// Worker-local only. A successful check on different layers must not clear an earlier alert.
export function checkScope(tool: Tool, args: unknown) {
  const { boxes, text } = record(args);
  const proposal = proposalScope(tool, args);
  if (proposal) return proposal;
  if (tool === "measureText" && typeof text === "string" && text.length <= 1200) return "text:" + text;
  if (tool !== "validateLayout" || !Array.isArray(boxes) || !boxes.length || boxes.length > 64) return;
  const ids = boxes.map(box => record(box).id);
  if (ids.every(id => typeof id === "string" && id.length <= 100)) return JSON.stringify(ids.sort());
}

// Only use names from the user's snapshot. Tool arguments are unvalidated at this point.
export function toolTarget(tool: Tool, args: unknown, context?: AgentContext) {
  if (!context) return;
  const { pageId, id, page, category, boxes, section, scope, kind, targetChapter } = record(args);
  const pages = context.pages;
  const active = pages.find(p => p.id === context.active)?.name;
  switch (tool) {
    case "searchSeries":
    case "proposeSeries": return context.webtoon ? "Série webtoon" : "Série BD";
    case "readStoryNodes":
    case "readStoryGraph":
    case "proposeStoryChanges":
      if (tool === "proposeStoryChanges" && scope === "chapter" && typeof targetChapter === "number" &&
        Number.isInteger(targetChapter) && targetChapter > 0 && targetChapter <= 9999) return "Chapitre " + targetChapter;
      return scope === "series" ? "Série" : scope === "chapter" ? "Chapitre" : undefined;
    case "readReferences":
      return kind === "story" ? storyGuideName : kind === "style" ? "Styles" : kind === "character" ? "Personnages" : "Fiches actives";
    case "readChapter": return context.chapterNumber ? "Chapitre " + context.chapterNumber : undefined;
    case "readPage": {
      if (typeof page !== "number" || !Number.isInteger(page) || !pages[page - 1]) return;
      const name = pages[page - 1].name;
      return name && name !== "Page " + page ? `Page ${page} · ${name}` : "Page " + page;
    }
    case "readStoryPlan": return typeof section === "string" ? sections.get(section) : undefined;
    case "inspectPage": return pages.find(p => p.id === pageId)?.name;
    case "inspectLayer": {
      const index = context.layers.findIndex(l => l.id === id);
      if (index < 0) return;
      const name = context.layers[index].name;
      const duplicate = !name || context.layers.some((l, i) => i !== index && l.name === name);
      return [active, name, duplicate && `Calque n° ${index + 1}`].filter(Boolean).join(" · ");
    }
    case "getStudioPresets": return typeof category === "string" ? categories.get(category) : undefined;
    case "inspectSelection": return active;
    case "validateLayout": {
      const ids = Array.isArray(boxes) ? boxes.slice(0, 64).map(item => record(item).id) : [];
      const names = context.layers.filter(layer => ids.includes(layer.id)).map(layer => layer.name);
      return [active, ...names.slice(0, 2), names.length > 2 && `+${names.length - 2}`].filter(Boolean).join(" · ");
    }
    case "getPagePreview":
      if (typeof page === "number" && Number.isSafeInteger(page) && page > 0) return `Référence n° ${page}`;
  }
}

// Project a successful lookup back onto the immutable snapshot. The model
// cannot set a starting point or a navigation target by printing a tool name.
export function readingResult(
  tool: Tool, result: unknown, turn: Pick<Doc<"agentTurns">, "cards" | "storyGuide" | "narrative">,
  boards?: { chapter?: string; series?: string },
): Partial<PlanningOperation> {
  const r = record(result);
  if (tool === "searchSeries" && Array.isArray(r.matches) && r.matches.length) {
    const titles = r.matches.slice(0, 3).map(item => previewText(record(item).title, 80)).filter(Boolean);
    if (r.matches.length > 3) titles.push("+" + (r.matches.length - 3));
    return { target: titles.join(" · ") };
  }
  if (tool === "proposeSeries" && r.existing && typeof r.title === "string")
    return { target: r.title };
  if (tool === "readStoryPlan" && (r.section === "chapter" || r.section === "series") && boards?.[r.section])
    return { board: { scope: r.section } };
  if ((tool === "readStoryGraph" || tool === "readStoryNodes") && (r.scope === "series" || r.scope === "chapter")) {
    const data = boards?.[r.scope];
    if (!data) return {};
    const plan = JSON.parse(data) as StoryPlan;
    const ids = new Set(Array.isArray(r.nodes) ? r.nodes.map(n => record(n).id) : []);
    const nodes = tool === "readStoryNodes" || (r.filtered && ids.size === 1) ? plan.beats.filter(b => ids.has(b.id)) : [];
    return {
      board: { scope: r.scope, node: nodes.length === 1 ? nodes[0].id : undefined },
      target: [sections.get(r.scope), ...nodes.map(b => b.title || b.type)].join(" · "),
    };
  }
  if (tool === "readReferences" && Array.isArray(r.cards)) {
    const numbers = new Set(r.cards.map(c => record(c).number));
    const cards = sharedReferences(turn).filter(c => numbers.has(c.number));
    if (cards.length) return {
      target: cards.map(c => c.name).join(", "),
      ...(cards.length === 1 && { cardIndex: cards[0].number - 1 }),
    };
  }
  if (tool === "readChapter" || tool === "readPage") {
    const number = tool === "readChapter" ? r.continueFrom : r.page;
    const entry = turn.narrative?.find(p => p.page === number);
    if (entry) return {
      focus: { page: entry.page - 1, layers: [] },
      ...(tool === "readChapter" && { continueFrom: entry.page }),
    };
  }
  if (tool === "readStoryPlan" && r.section === "guide" && turn.storyGuide) return { cardIndex: turn.cards.length };
  if (tool === "readCharacters" && Array.isArray(r.characters)) {
    const names = new Set(r.characters.map(c => record(c).name));
    const matches = turn.cards.flatMap((card, index) =>
      card.kind === "character" && names.has(card.name) ? [{ index, name: card.name }] : []);
    if (matches.length) return {
      target: matches.map(c => c.name).join(", "),
      ...(matches.length === 1 && { cardIndex: matches[0].index }),
    };
  }
  return {};
}

export function planDetail(plan: AgentPlan) {
  const commands = plan.commands;
  if (!commands.length) return "Réponse sans modification";
  const pages = new Set(commands.map(c => c.pageId));
  return count(commands.length, "modification") + " sur " + count(pages.size, "page");
}

// Project results onto a short allowlist. Never serialize dialogue, tool errors, images or model output.
export function toolDetail(tool: Tool, value: unknown, ok: boolean, context?: AgentContext, invalidField?: unknown) {
  const r = record(value);
  if (!ok || "error" in r) {
    if (isStoryProposal(tool)) return proposalDetail(r.error, invalidField);
    if (tool === "readStoryPlan") return "Extrait non partagé";
    if (tool === "readChapter") return "Point de départ indisponible";
    if (tool === "readPage" || tool === "readCharacters") return "Référence indisponible";
    return tool === "proposeChanges" && r.valid === false ? "Simulation invalide" : "Vérification impossible";
  }
  switch (tool) {
    case "readStoryNodes":
    case "readStoryGraph":
      if (typeof r.summary === "string" && !r.nodes) return "Texte complet";
      return [Array.isArray(r.threads) && count(r.threads.length, "fil"),
        Array.isArray(r.nodes) && count(r.nodes.length, "carte"), Array.isArray(r.links) && count(r.links.length, "lien")]
        .filter(Boolean).join(" · ");
    case "readReferences": return Array.isArray(r.cards) ? count(r.cards.length, "fiche") : undefined;
    case "proposeStoryChanges":
      return [r.chapterAction === "create" ? "Création proposée" : r.chapterAction === "open" ? "Ouverture proposée"
        : r.chapterAction === "auto" && "Ouverture ou création proposée", r.summary && "Texte",
        ...(["threads", "nodes", "links"] as const).map((field, i) => {
        const n = r[field];
        return typeof n === "number" && n > 0 && count(n, ["fil", "carte", "lien"][i]);
      })].filter(Boolean).join(" · ");
    case "searchSeries": return Array.isArray(r.matches) && r.matches.length
      ? count(r.matches.length, "série") + " consultée" + (r.matches.length > 1 ? "s" : "") : "Aucune série trouvée";
    case "proposeSeries":
      if (r.pendingApproval === false) return "Série à préciser · Aucun changement";
      if (r.conflicts) return "Conflit de fiches · À vérifier";
      return typeof r.chapters === "number" ? (r.existing ? "Série existante · " : "") +
        count(r.chapters, "chapitre") + " à rattacher · À valider" : undefined;
    case "proposeReferences": {
      const kinds = new Set(Array.isArray(r.kinds) ? r.kinds : []);
      return [kinds.has("story") && storyGuideName, kinds.has("character") && "Personnages",
        kinds.has("style") && "Styles"].filter(Boolean).join(" · ");
    }
    case "readChapter": {
      const ending = Array.isArray(r.ending) && r.ending.slice(-2).flatMap(item => {
        const page = record(item).page;
        return typeof page === "number" && Number.isInteger(page) && context?.pages[page - 1] ? [page] : [];
      });
      if (ending && ending.length) return "Détail p. " + ending.join(" et ");
      if (Array.isArray(r.pages)) return count(r.pages.length, "page") + " dans le récit";
      break;
    }
    case "readPage":
      return [r.corrected ? "Résumé de l’auteur" : r.summary && "Résumé", r.excerpt && "Extrait",
        r.getPagePreview && "Aperçu joint"].filter(Boolean).join(" · ") || "Page en contexte";
    case "readCharacters": return Array.isArray(r.characters) ? count(r.characters.length, "fiche") : undefined;
    case "readStoryPlan": return r.section === "guide" ? "Fiche jointe" : "Extrait partagé";
    case "inspectPage": {
      if (!Array.isArray(r.layers)) return "Page de référence en lecture seule";
      const protectedIds = context && lockedLayerIds(context.layers);
      const locked = r.layers.filter(l => protectedIds?.has(record(l).id as string)).length;
      return [count(r.layers.length, "calque") + (typeof r.count === "number" && r.count > r.layers.length ? " sur " + r.count : ""),
        locked && count(locked, "verrouillé")].filter(Boolean).join(" · ");
    }
    case "inspectLayer":
      return r.editable === true ? "Calque modifiable" : r.editable === false ? "Calque verrouillé" : undefined;
    case "inspectSelection":
      if (typeof r.count === "number" && Array.isArray(r.editableImages))
        return count(r.count, "calque") + " dans la sélection · " + count(r.editableImages.length, "image") + " à disposition";
      break;
    case "getPagePreview": return "Zone agrandie";
    case "getStudioPresets": {
      const list = Object.values(r).find(Array.isArray);
      return list ? count(list.length, "modèle") : "Réglages disponibles";
    }
    case "measureText":
      if (typeof r.lines === "number" && typeof r.requiredHeight === "number")
        return count(r.lines, "ligne") + ` · ${r.requiredHeight} px estimés · ` + (r.fits ? "texte contenu" : "débordement");
      break;
    case "validateLayout": {
      const outside = Array.isArray(r.outside) && r.outside.length;
      const overlaps = Array.isArray(r.overlaps) && r.overlaps.length;
      return [outside && count(outside, "débordement"), overlaps && count(overlaps, "chevauchement")]
        .filter(Boolean).join(" · ") || "Aucun conflit détecté";
    }
    case "proposeChanges":
      if (r.valid === false) return "Simulation invalide";
      if (typeof r.commands === "number" && typeof r.images === "number")
        return count(r.commands, "modification") + " · " + count(r.images, "illustration");
  }
}
