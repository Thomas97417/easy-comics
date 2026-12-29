import type { SeriesLookup, SeriesMember, SeriesTarget } from "../../agent/story-series";
import { maxVisualCards } from "../../agent/cards";
import { comicSearchFilter, normalizeSearchText } from "../../search-text";
import { sha256 } from "../../storage/signature";
import type { StoryPlan } from "../../story-plan";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { seriesDraftNumbers, seriesPlot } from "../comicSeries";
import { draftCards, legacyCards, seriesCards } from "./cardSeries";

type Series = Doc<"series">;

function titleKey(title: string) {
  return normalizeSearchText(title) || title.trim().toLowerCase();
}

function compatible(ctx: QueryCtx, ownerId: string, webtoon: boolean) {
  return ctx.db.query("series").withIndex("by_owner_and_format", q =>
    q.eq("ownerId", ownerId).eq("webtoon", webtoon || undefined)).order("desc");
}

// Refaire la vérification dans la transaction, même si le modèle n’a pas cherché de série.
export async function titleTaken(ctx: QueryCtx, ownerId: string, webtoon: boolean, title: string) {
  const key = titleKey(title);
  for await (const entry of compatible(ctx, ownerId, webtoon)) if (titleKey(entry.title) === key) return true;
  return false;
}

function overview(plot: Doc<"seriesPlots"> | null) {
  if (!plot) return "";
  const { summary, beats } = JSON.parse(plot.data) as StoryPlan;
  return [summary.slice(0, 360), ...beats.slice(0, 4).map(b => b.title)].filter(Boolean).join(" · ").slice(0, 540);
}

async function checkCards(ctx: QueryCtx, series: Series, members: SeriesMember[]) {
  const { ownerId } = series;
  const shared = await seriesCards(ctx, series, await legacyCards(ctx, ownerId));
  const visual = shared.filter(c => c.kind !== "story");
  const names = new Set(visual.map(c => c.kind + "/" + titleKey(c.name)));
  const conflicts = new Set<string>();
  let total = visual.length;
  for (const { draftKey } of members) {
    for (const card of await draftCards(ctx, { ownerId, draftKey })) {
      if (card.seriesId || card.kind === "story") continue;
      const key = card.kind + "/" + titleKey(card.name);
      if (names.has(key)) conflicts.add(card.name);
      names.add(key);
      total++;
    }
  }
  return { conflicts: [...conflicts].slice(0, maxVisualCards), overLimit: total > maxVisualCards };
}

export async function inspectSeries(ctx: QueryCtx, series: Series, members: SeriesMember[]): Promise<SeriesTarget> {
  const { _id: id, title, ownerId, chapterCount } = series;
  const plot = await seriesPlot(ctx, id);
  const numbers = await seriesDraftNumbers(ctx, id, plot) ?? [];
  const scheduled = await ctx.db.query("comicProjects").withIndex("by_owner_and_schedule", q =>
    q.eq("ownerId", ownerId).gt("scheduled.at", undefined)).filter(q => q.eq(q.field("scheduled.seriesId"), id)).collect();
  const known = new Set(numbers.map(d => d.draftKey));
  const drafts = ctx.db.query("comicProjects").withIndex("by_series_drafts", q => q.eq("ownerId", ownerId)
    .eq("targetSeries", id).eq("publicationId", undefined).eq("scheduled.at", undefined));
  // Les brouillons sans numéro correspondent tous au prochain chapitre de l’atelier.
  let after = chapterCount + scheduled.length;
  for await (const draft of drafts) {
    if (!draft.folder && !known.has(draft.draftKey)) { after++; break; }
  }
  for (const item of numbers) after = Math.max(after, item.number);
  return { id, title, chapterCount, revision: plot?.revision ?? 0, after,
    summary: overview(plot) || series.description.slice(0, 360), ...await checkCards(ctx, series, members) };
}

export async function lookupSeries(ctx: QueryCtx, turn: Doc<"agentTurns">,
  { query, offset = 0, inspect, reference }: Parameters<SeriesLookup>[0]): ReturnType<SeriesLookup> {
  const members = turn.workspace?.chapters?.members;
  if (!members?.length || !turn.workspace?.chapters?.attach || turn.workspace.seriesId ||
      !turn.workspace.series || !turn.workspace.chapter || turn.status !== "planning") return { matches: [], exact: 0 };
  const filter = comicSearchFilter(query);
  const key = titleKey(query);
  const same: Series[] = [], related: Series[] = [];
  for await (const entry of compatible(ctx, turn.ownerId, !!JSON.parse(turn.context).webtoon)) {
    const name = titleKey(entry.title);
    if (name === key) same.push(entry);
    else if (!key || filter.matchesNormalized(name) || name.includes(key) ||
      (name.length >= 5 && key.includes(name))) related.push(entry);
  }

  // Références éphémères pour distinguer deux homonymes, limitées à cette demande.
  const alias = async (item: Series) => (await sha256(turn._id + "/" + item._id)).slice(0, 12);
  if (inspect) {
    let selected: Series | undefined;
    if (reference) {
      for (const item of same) if (await alias(item) === reference) selected = item;
    } else if (same.length === 1) selected = same[0];
    if (selected) return { matches: [], exact: same.length, target: await inspectSeries(ctx, selected, members) };
  }
  const found = [...same, ...related];
  const page = found.slice(offset, offset + 6);
  const matches = await Promise.all(page.map(async item => ({
    title: item.title, reference: await alias(item), chapterCount: item.chapterCount,
    description: item.description.slice(0, 240), summary: overview(await seriesPlot(ctx, item._id)),
  })));
  const next = offset + page.length;
  return { matches, exact: same.length, nextOffset: next < found.length ? next : undefined };
}
