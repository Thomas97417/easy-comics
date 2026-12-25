import { cardText } from "@my-better-t-app/backend/story-content";
import type { Beat, StoryLink, StoryPlan, StoryThread } from "@my-better-t-app/backend/story-plan";
import type { Comic } from "../model";

export type { Beat, StoryLink, StoryPlan, StoryThread };
export type PlanChange = (current: StoryPlan) => StoryPlan;
export type Scope = "chapter" | "series";

export const emptyPlan: StoryPlan = {
  threads: [{ id: "main", name: "Fil principal", color: "coral" }],
  beats: [], links: [], summary: "",
};

export function hasStoryContent(plan?: StoryPlan) {
  const initial = emptyPlan.threads[0];
  return !!plan && (!!plan.summary.trim() || !!plan.beats.length ||
    plan.threads.some(t => t.id !== initial.id || t.name !== initial.name || t.color !== initial.color));
}

export const cardWidth = 212;
export const cardHeight = 134;
const gapX = 104, gapY = 68;
export const stepX = cardWidth + gapX;
export const stepY = cardHeight + gapY;

export function cardBox({ x, y, width = cardWidth, height = cardHeight }: Pick<Beat, "x" | "y" | "width" | "height">) {
  return { x, y, width, height };
}

export function chapterPlan(comic: Comic): StoryPlan {
  return { ...(comic.plot ?? emptyPlan), summary: comic.scenario ?? "" };
}

export function changePlan(comic: Comic, scope: Scope, update: PlanChange): Comic {
  if (scope === "series") return { ...comic, seriesPlot: update(comic.seriesPlot ?? emptyPlan) };
  const { summary, ...plot } = update(chapterPlan(comic));
  return { ...comic, scenario: summary || undefined, plot };
}

export function nextBeat(plan: StoryPlan, source?: Beat, patch: Partial<Beat> = {}): Beat {
  const thread = patch.thread ?? source?.thread ?? plan.threads[0].id;
  const lane = plan.threads.findIndex(item => item.id === thread);
  const last = source ?? plan.beats.filter(item => item.thread === thread).sort((a, b) => b.x - a.x)[0];
  const x = last ? last.x + cardBox(last).width + gapX : 0;
  let y = last?.y ?? lane * stepY;
  const occupied = plan.beats.map(cardBox).filter(b => x < b.x + b.width + 20 && x + cardWidth + 20 > b.x);
  for (const box of occupied.sort((a, b) => a.y - b.y)) {
    if (y < box.y + box.height + 20 && y + cardHeight + 20 > box.y) y = box.y + box.height + gapY;
  }
  return { id: crypto.randomUUID(), title: "", type: "Idée", body: "", character: "", x, y, thread, ...patch };
}

export function connect(plan: StoryPlan, link: StoryLink) {
  if (link.from === link.to || !plan.beats.some(b => b.id === link.from) || !plan.beats.some(b => b.id === link.to)) return plan;
  const previous = plan.links.find(l => l.from === link.from && l.to === link.to);
  if (previous?.relation === link.relation) return plan;
  return { ...plan, links: previous ? plan.links.map(l => l === previous ? link : l) : [...plan.links, link] };
}

export function removeBeat(plan: StoryPlan, id: string): StoryPlan {
  return { ...plan, beats: plan.beats.filter(b => b.id !== id), links: plan.links.filter(l => l.from !== id && l.to !== id) };
}

export function patchBeat(plan: StoryPlan, id: string, patch: Partial<Beat>) {
  return { ...plan, beats: plan.beats.map(b => b.id === id ? { ...b, ...patch } : b) };
}

// Une ligne par fil. Les causes passent avant les conséquences, les boucles gardent leur ordre d’écriture.
export function arrange(plan: StoryPlan): StoryPlan {
  const remaining = new Set(plan.beats.map(beat => beat.id));
  const columns = new Map<string, number>();
  const lanes = new Map<string, number>();
  while (remaining.size) {
    const beat = plan.beats.find(b => remaining.has(b.id) &&
      !plan.links.some(link => link.to === b.id && remaining.has(link.from))) ??
      plan.beats.find(b => remaining.has(b.id))!;
    const parents = plan.links.filter(link => link.to === beat.id).map(link => (columns.get(link.from) ?? -1) + 1);
    const column = Math.max(lanes.get(beat.thread) ?? 0, ...parents);
    columns.set(beat.id, column);
    lanes.set(beat.thread, column + 1);
    remaining.delete(beat.id);
  }
  const widths: number[] = [];
  const heights = new Map<string, number>();
  for (const beat of plan.beats) {
    const column = columns.get(beat.id)!;
    const { width, height } = cardBox(beat);
    widths[column] = Math.max(widths[column] ?? 0, width);
    heights.set(beat.thread, Math.max(heights.get(beat.thread) ?? 0, height));
  }
  const left = [0];
  for (const width of widths) left.push(left.at(-1)! + width + gapX);
  const top = new Map<string, number>();
  let y = 0;
  for (const thread of plan.threads) {
    top.set(thread.id, y);
    y += (heights.get(thread.id) ?? cardHeight) + gapY;
  }
  return { ...plan, beats: plan.beats.map(b => ({
    ...b, x: left[columns.get(b.id)!], y: top.get(b.thread)!,
  })) };
}

export function openQuestions(plan: StoryPlan) {
  return plan.beats.filter(b => (b.type === "Question" || b.type === "Indice") &&
    !plan.links.some(l => l.from === b.id && (l.relation === "Résout" ||
      plan.beats.some(other => other.id === l.to && (other.type === "Résolution" || other.type === "Révélation")))));
}

export function beatTitle(b: Beat) {
  return b.title.trim() || cardText(b.body, false).trim().split("\n")[0]?.slice(0, 60) || b.type;
}

export function planText(plan: StoryPlan, comic?: Comic) {
  const parts: string[] = [];
  if (plan.summary) parts.push(plan.summary);
  for (const thread of plan.threads) {
    const beats = plan.beats.filter(b => b.thread === thread.id).sort((a, b) => a.x - b.x || a.y - b.y);
    if (!beats.length) continue;
    parts.push(thread.name.toUpperCase());
    for (const beat of beats) {
      const anchor = beat.chapter ? "Chapitre " + beat.chapter : comic?.pages.find(p => p.id === beat.pageId)?.name;
      const title = [anchor, beat.type, beat.title, beat.character].filter(Boolean).join(" · ");
      const links = plan.links.filter(l => l.from === beat.id).map(l => {
        const to = plan.beats.find(b => b.id === l.to);
        return to ? "→ " + l.relation + " · " + beatTitle(to) : "";
      });
      parts.push([title, cardText(beat.body), ...links].filter(Boolean).join("\n"));
    }
  }
  return parts.join("\n\n");
}
