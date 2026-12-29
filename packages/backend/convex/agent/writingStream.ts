"use node";
import { isDeepStrictEqual } from "node:util";
import { parsePartialJSON } from "@tanstack/ai";
import { maxComicTitleLength } from "../../comic-file";
import { isStoryProposal, type WritingPreview } from "../../agent/activity";
import { previewText, record } from "../../agent/activity-details";
import { maxStoryGuideLength, maxVisualCards, storyGuideName } from "../../agent/cards";
import { beatTypes, emptyPlan, maxThreads, type StoryPlan } from "../../story-plan";
import { cardText, maxCardText } from "../../story-content";
import type { Boards } from "./storyTools";

type Item = WritingPreview["items"][number];
type Area = WritingPreview["scope"];
type Buffer = { tool: string; raw: string; next: number; preview?: WritingPreview };

function entries(value: unknown, count: number) {
  return Array.isArray(value) ? value.slice(0, count).map(record) : [];
}

// Only a window of prose crosses the live channel. Keep the end being
// written visible even during a very long synopsis. Full edits go through
// the independent server tool and review flow.
function group(scope: Area, items: Item[]): WritingPreview | undefined {
  const visible = items.filter(item => item.title || item.text);
  if (!visible.length) return;
  let left = 16_000;
  let start = visible.length;
  while (start) {
    const item = visible[start - 1];
    const length = item.title.length + item.text.length;
    if (length > left && start < visible.length) break;
    if (length > left) item.text = "…" + item.text.slice(item.title.length + 1 - left).replace(/^[\uDC00-\uDFFF]/, "");
    left -= length;
    start--;
  }
  return { scope, items: visible.slice(start), earlier: start, prepared: false };
}

export function writingStream(boards?: Boards, previous?: WritingPreview[]) {
  const retained = new Map(previous?.filter(g => g.prepared).map(g => [g.scope, g]));
  const pending = new Map<string, Buffer>();
  const plans: Partial<Record<keyof Boards, StoryPlan>> = {};

  // Tool inputs may be incomplete, invalid or contain private identifiers.
  // Never send the arguments, tool call IDs, links or source records to React.
  function project(tool: string, value: unknown, complete: boolean) {
    if (!boards) return;
    const data = record(value);
    if (tool === "proposeSeries" && boards.series) {
      return group("collection", [{ label: "Titre de la série", title: previewText(data.title, maxComicTitleLength), text: "" }]);
    }
    if (tool === "proposeReferences") {
      return group("references", entries(data.cards, maxVisualCards + 1).map(card => ({
        label: card.kind === "style" ? "Style" : card.kind === "character" ? "Personnage" : "Fiche",
        title: card.kind === "story" ? storyGuideName : previewText(card.name, 80),
        text: previewText(card.description, card.kind === "story" ? maxStoryGuideLength : 1500),
      })));
    }
    const scope = data.scope;
    if (tool !== "proposeStoryChanges" || (scope !== "series" && scope !== "chapter") || !boards[scope]) return;
    const items: Item[] = [];
    const number = data.targetChapter;
    const other = scope === "chapter" && typeof number === "number" && Number.isInteger(number) && number > 0 && number <= 9999;
    const plan = other ? emptyPlan : (plans[scope] ??= JSON.parse(boards[scope]) as StoryPlan);
    if (other) items.push({ label: "Chapitre cible", title: "Chapitre " + number, text: previewText(data.chapterTitle, 100) });
    if (data.summary) items.push({ label: scope === "series" ? "Intrigue" : "Scénario",
      title: "", text: previewText(data.summary, 60_000) });
    for (const thread of entries(data.threads, maxThreads)) {
      if (other && thread.id === emptyPlan.threads[0].id) continue;
      items.push({ label: "Fil", title: previewText(thread.name, 80), text: "" });
    }
    for (const node of entries(data.nodes, 40)) {
      const original = plan.beats.find(beat => beat.id === node.id);
      const body = previewText(node.body, maxCardText);
      const previous = original && cardText(original.body);
      const title = previewText(node.title, 140);
      const type = beatTypes.find(type => type === node.type);
      const character = previewText(node.character, 120);
      if (!title && !body && !character && !type) continue;
      items.push({
        label: [type ?? "Carte", character].filter(Boolean).join(" · "),
        title: title || original?.title || "",
        text: previous === body || (!complete && previous?.startsWith(body)) ? "" : body,
      });
    }
    return group(scope, items);
  }

  return {
    start(id: string, tool: string) {
      if (boards && isStoryProposal(tool))
        pending.set(id, { tool, raw: "", next: 0 });
    },
    read(id: string, delta: string, end: boolean, input?: unknown) {
      const buffer = pending.get(id);
      if (!buffer) return false;
      buffer.raw += delta;
      if (!end && Date.now() < buffer.next) return false;
      const preview = project(buffer.tool, input ?? parsePartialJSON(buffer.raw), end);
      if (preview || buffer.raw.length > 1024) buffer.next = Date.now() + 200;
      if (!preview || isDeepStrictEqual(preview, buffer.preview)) return false;
      buffer.preview = preview;
      return true;
    },
    executing(id: string, tool: string, args: unknown) {
      // Some providers deliver a complete call without streaming its arguments.
      const preview = project(tool, args, true);
      if (preview) pending.set(id, { tool, raw: "", next: 0, preview });
      else pending.delete(id);
    },
    finish(id: string, accepted: boolean) {
      const preview = pending.get(id)?.preview;
      pending.delete(id);
      if (accepted && preview) retained.set(preview.scope, { ...preview, prepared: true });
    },
    get groups() {
      const groups = new Map(retained);
      for (const { preview } of pending.values()) {
        if (!preview) continue;
        // Keep the active revision below the completed groups in the chat.
        groups.delete(preview.scope);
        groups.set(preview.scope, preview);
      }
      return groups.size ? [...groups.values()] : undefined;
    },
  };
}
