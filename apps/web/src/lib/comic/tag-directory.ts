import { normalizeSearchText } from "@my-better-t-app/backend/search-text";
import { seriesTags, type SeriesTag } from "@my-better-t-app/backend/series-tags";
import type { PaginationResult } from "convex/server";

export const tagSlug = (tag: SeriesTag) => normalizeSearchText(tag.replaceAll("+", " plus ")).replaceAll(" ", "-");
export const tagPath = (tag: SeriesTag) => `/tags/${tagSlug(tag)}`;
const bySlug = new Map(seriesTags.map(tag => [tagSlug(tag), tag]));
export const tagFromSlug = (slug: string) => bySlug.get(slug);

type Total = { tag: SeriesTag; count: number };
export type TagSummary = Total & { views: number };

export async function tagTotals(read: (cursor: string | null) => Promise<PaginationResult<Total>>) {
  const totals = new Map<SeriesTag, number>();
  let cursor: string | null = null;
  do {
    const result = await read(cursor);
    for (const { tag, count } of result.page) {
      if (count > 0) totals.set(tag, (totals.get(tag) ?? 0) + count);
    }
    cursor = result.isDone ? null : result.continueCursor;
  } while (cursor !== null);
  return totals;
}

export function tagDirectory(counts: Map<SeriesTag, number>, recent: Map<SeriesTag, number>): TagSummary[] {
  return Array.from(counts, ([tag, count]) => ({ tag, count, views: recent.get(tag) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "fr"));
}
