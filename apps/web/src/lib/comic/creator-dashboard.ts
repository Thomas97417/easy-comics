import { addTotals, emptyTotals, forPeriod, type Period, type ReadingTotals } from "@my-better-t-app/backend/creator-metrics";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";

type Chapter = FunctionReturnType<typeof api.comicViews.dashboard>["page"][number];
type Audience = FunctionReturnType<typeof api.comicViews.audience>["page"][number];
export type Ranking = {
  id: string; title: string; detail?: string; allTime: number; totals: ReadingTotals; series: boolean;
};

function chapterName(chapter: Chapter) {
  return chapter.chapter ? `Ch. ${chapter.chapter} · ${chapter.title}` : chapter.title;
}

export function creatorReport(records: Chapter[], followers: Audience[], today: number, period: Period) {
  const start = today - period + 1;
  const since = records.find(chapter => chapter.since !== undefined)?.since;
  const timeline = Array.from({ length: period }, (_, index) => {
    const day = start + index;
    const initial: number | null = since === undefined || day < since ? null : 0;
    return { day, views: initial, comics: initial, webtoons: initial };
  });
  const totals = emptyTotals();
  const series = new Map<string, Ranking>();
  const newFollowers = followers.reduce((sum, page) => sum + forPeriod(page, period), 0);
  let allTime = 0;
  const chapters = records.map(chapter => {
    const values = forPeriod(chapter.totals, period);
    addTotals(totals, values);
    allTime += chapter.allTime;
    const format = chapter.webtoon ? "webtoons" : "comics";
    for (const { day, views } of chapter.daily) {
      const sample = timeline[day - start];
      if (!sample) continue;
      sample[format] = (sample[format] ?? 0) + views;
      sample.views = (sample.views ?? 0) + views;
    }
    const collection = chapter.series;
    if (collection) {
      const entry = series.get(collection._id) ?? {
        id: collection._id, title: collection.title, series: true, allTime: 0, totals: emptyTotals(),
      };
      addTotals(entry.totals, values);
      entry.allTime += chapter.allTime;
      series.set(entry.id, entry);
    }
    return {
      id: chapter._id, title: chapterName(chapter), detail: collection?.title, series: false,
      allTime: chapter.allTime, totals: values, webtoon: chapter.webtoon,
      stopCount: values.stops.reduce((sum, count) => sum + count, 0),
    };
  });
  return { totals, newFollowers, timeline, since, allTime, series: [...series.values()], chapters };
}

export type CreatorReport = ReturnType<typeof creatorReport>;
export type ChapterReport = CreatorReport["chapters"][number];

export function rankByViews<T extends Ranking>(entries: T[], allTime: boolean) {
  const views = (item: T) => allTime ? item.allTime : item.totals.views;
  return entries.filter(item => views(item) > 0)
    .sort((a, b) => views(b) - views(a) || b.totals.finished - a.totals.finished || a.title.localeCompare(b.title, "fr"));
}

const percent = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 });

export function rate(value: number, base: number) {
  return base ? percent.format(value / base) : "—";
}
