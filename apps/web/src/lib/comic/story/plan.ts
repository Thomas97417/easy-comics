import { cardText } from "@my-better-t-app/backend/story-content";
import { cardBox, cardHeight, gapX, gapY } from "@my-better-t-app/backend/story-graph";
import type { Beat, StoryLink, StoryPlan, StoryThread } from "@my-better-t-app/backend/story-plan";
import type { Comic } from "../model";

export type { Beat, StoryLink, StoryPlan, StoryThread };
export { cardBox, cardHeight, cardWidth, connect, nextBeat, patchBeat, removeBeat, stepX, stepY } from "@my-better-t-app/backend/story-graph";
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

export function chapterPlan(comic: Comic): StoryPlan {
  return { ...(comic.plot ?? emptyPlan), summary: comic.scenario ?? "" };
}

export function changePlan(comic: Comic, scope: Scope, update: PlanChange): Comic {
  if (scope === "series") return { ...comic, seriesPlot: update(comic.seriesPlot ?? emptyPlan) };
  const { summary, ...plot } = update(chapterPlan(comic));
  return { ...comic, scenario: summary || undefined, plot };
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
