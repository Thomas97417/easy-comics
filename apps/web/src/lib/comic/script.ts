import { normalizeSearchText } from "@my-better-t-app/backend/search-text";
import { joinDialogue, splitDialogue } from "./bubbles/double";
import { newBubble } from "./bubbles/presets";
import { indexLayers } from "./layer-index";
import { flattenLayers, mapLayers } from "./layer-stack";
import { newText, type Comic, type ComicPage, type TextLayer } from "./model";
import { readingOrder } from "./order";
import { rightToLeft } from "./spreads";
import { chapterPlan, planText } from "./story/plan";

export type ScriptLine = {
  layer: TextLayer;
  kind: "bubble" | "text" | "sound";
  group?: string;
  locked: boolean;
  reply: number;
  text: string;
  speaker?: string;
};

function replies(layer: TextLayer) {
  return layer.kind === "bubble" && layer.bubbleStyle?.shape === "double"
    ? splitDialogue(layer.text, layer.dialogueBreak) : [layer.text];
}

export function scriptLines(page: ComicPage, rtl: boolean): ScriptLine[] {
  const { byId, immovable } = indexLayers(page.layers);
  return readingOrder(page.layers, undefined, rtl).flatMap((layer): ScriptLine[] => {
    if (layer.kind !== "text" && layer.kind !== "bubble") return [];
    return replies(layer).map((text, reply) => ({
      layer, reply, text,
      kind: layer.kind === "text" && layer.sound ? "sound" : layer.kind,
      speaker: layer.kind === "bubble" ? (reply ? layer.secondSpeaker : layer.speaker) : undefined,
      group: byId.get(layer.id)?.ancestors.at(-1)?.name,
      locked: immovable.has(layer.id),
    }));
  });
}

export function editScriptLine(page: ComicPage, line: ScriptLine, field: "speaker" | "text", value: string) {
  const layers = mapLayers(page.layers, layer => {
    if (layer.id !== line.layer.id || layer.locked || (layer.kind !== "text" && layer.kind !== "bubble")) return layer;
    const parts = replies(layer);
    if (line.reply >= parts.length) return layer;
    if (field === "speaker") {
      const speaker = value.trim() || undefined;
      const key = line.reply ? "secondSpeaker" : "speaker";
      return layer.kind === "bubble" && layer[key] !== speaker ? { ...layer, [key]: speaker } : layer;
    }
    if (parts[line.reply] === value) return layer;
    parts[line.reply] = value;
    return parts.length === 2 ? { ...layer, ...joinDialogue(parts[0], parts[1]) } : { ...layer, text: value };
  });
  return layers === page.layers ? page : { ...page, layers };
}

export const scriptLabels = { bubble: "Dialogue", text: "Texte", sound: "Onomatopée" };

export function newScriptLayer(page: ComicPage, kind: TextLayer["kind"]) {
  const layer = kind === "bubble" ? newBubble(page) : newText(page, "text");
  const others = flattenLayers(page.layers).filter(other => "text" in other && !other.hidden)
    .sort((a, b) => a.y - b.y);
  const margin = page.margin ?? 32;
  let next = margin;
  let gap: number | undefined;
  for (const other of others) {
    if (next + layer.height + 32 <= other.y) gap ??= next;
    next = Math.max(next, other.y + other.height + 32);
  }
  const y = next + layer.height <= page.height - margin ? next : gap ?? layer.y;
  return { ...layer, y, text: "" };
}

export type ScriptFilter = { query: string; kind: "all" | "scenario" | ScriptLine["kind"] };

export function scriptMatches(comic: Comic, { query, kind }: ScriptFilter) {
  const needle = normalizeSearchText(query);
  const notes = kind === "all" || kind === "scenario";
  function matches(value: string) {
    return needle ? normalizeSearchText(value).includes(needle) : value.includes(query.trim());
  }
  const pages = new Map(comic.pages.map(page => {
    const wholePage = matches(page.name);
    const lines = scriptLines(page, rightToLeft(comic)).filter(line =>
      (kind === "all" || kind === line.kind) &&
      (wholePage || matches([line.group, line.layer.name, line.speaker, line.text].join(" "))),
    );
    return [page.id, {
      scene: notes && (wholePage || matches(page.scene ?? "")),
      lines: new Set(lines.map(lineKey)),
    }];
  }));
  return { pages, scenario: notes && matches(comic.scenario ?? "") };
}

export function lineKey(line: ScriptLine) {
  return line.layer.id + "/" + line.reply;
}

export function scriptText(comic: Comic) {
  const sections = [comic.title];
  const chapter = planText(chapterPlan(comic), comic);
  if (chapter) sections.push("Scénario\n" + chapter);
  for (const page of comic.pages) {
    const lines = [page.name];
    if (page.scene) lines.push(page.scene);
    for (const line of scriptLines(page, rightToLeft(comic))) {
      const label = line.speaker || scriptLabels[line.kind];
      lines.push((line.layer.hidden ? "[Masqué] " : "") + label + " — " + line.text);
    }
    sections.push(lines.join("\n"));
  }
  return sections.join("\n\n") + "\n";
}
