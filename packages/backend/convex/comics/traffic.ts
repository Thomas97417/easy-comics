import { utcDay } from "../../time";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { nextPublicChapter } from "./visibility";
import { viewWindowMs } from "./views";

type Visit = Doc<"recentChapterViews">;
type Chapter = Doc<"publications">;
type Report = {
  visitorKey: string;
  page?: number;
  finished?: boolean;
  previous?: { publicationId: Id<"publications">; visitorKey: string };
};

export function validVisitor(key: string) {
  return key.length === 64 && !/[^0-9a-f]/.test(key);
}

export function recentVisit(ctx: MutationCtx, publicationId: Id<"publications">, key: string) {
  const cutoff = Date.now() - viewWindowMs;
  return ctx.db.query("recentChapterViews").withIndex("by_publication_and_visitor", q =>
    q.eq("publicationId", publicationId).eq("visitorKey", key).gt("_creationTime", cutoff)).first();
}

function daily(ctx: MutationCtx, publicationId: Id<"publications">, day: number) {
  return ctx.db.query("chapterDays").withIndex("by_chapter_day", q =>
    q.eq("publicationId", publicationId).eq("day", day)).unique();
}

// Le serveur détermine le prochain chapitre public au moment de la fin de lecture.
// Aucun lien entre les deux clés de navigateur n’est enregistré.
async function recordContinuation(ctx: MutationCtx, chapter: Chapter, from: NonNullable<Report["previous"]>) {
  if (!chapter.seriesId || !validVisitor(from.visitorKey)) return;
  const visit = await recentVisit(ctx, from.publicationId, from.visitorKey);
  if (!visit?.finished || visit.nextId !== chapter._id || visit.continued) return;
  const counts = await daily(ctx, from.publicationId, utcDay(visit._creationTime));
  if (!counts) return;
  await ctx.db.patch(visit._id, { continued: true });
  await ctx.db.patch(counts._id, { continued: counts.continued + 1 });
}

export async function recordTraffic(ctx: MutationCtx, chapter: Chapter, visit: Visit | null, report: Report) {
  const { page, visitorKey, previous } = report;
  if (previous) await recordContinuation(ctx, chapter, previous);
  if (visit && (visit.finished || visit.page === undefined || page === undefined)) return;

  const finished = !!report.finished && page === chapter.pages.length - 1;
  if (visit && !finished) {
    if (page! > visit.page!) await ctx.db.patch(visit._id, { page });
    return;
  }
  const next = finished && chapter.seriesId && chapter.chapter !== undefined
    ? await nextPublicChapter(ctx, chapter.seriesId, chapter.chapter) : null;
  const fields = { page, finished: finished ? true as const : undefined, nextId: next?._id };
  const publicationId = chapter._id;
  if (visit) await ctx.db.patch(visit._id, fields);
  else await ctx.db.insert("recentChapterViews", { publicationId, visitorKey, ...fields });

  const day = utcDay(visit?._creationTime ?? Date.now());
  const row = await daily(ctx, publicationId, day);
  const counts = {
    views: (row?.views ?? 0) + Number(!visit),
    started: (row?.started ?? 0) + Number(!visit && page !== undefined),
    finished: (row?.finished ?? 0) + Number(finished),
    eligible: (row?.eligible ?? 0) + Number(!!next),
  };
  if (row) await ctx.db.patch(row._id, counts);
  else {
    await ctx.db.insert("chapterDays", { publicationId, day, ...counts, continued: 0, stops: [] });
    const creator = await ctx.db.get(chapter.creatorId);
    if (creator && creator.analyticsSince === undefined) await ctx.db.patch(creator._id, { analyticsSince: day });
  }
}

// Un arrêt est définitif pour cette visite seulement après expiration de la fenêtre.
// Une reprise, un retour en arrière ou un passage à minuit ne crée pas un deuxième arrêt.
export async function summarizeStops(ctx: MutationCtx, expired: Visit[]) {
  const groups = new Map<string, { publicationId: Id<"publications">; day: number; pages: number[] }>();
  for (const { _creationTime, publicationId, page, finished } of expired) {
    if (finished || page === undefined) continue;
    const day = utcDay(_creationTime);
    const key = publicationId + "/" + day;
    const group = groups.get(key) ?? { publicationId, day, pages: [] };
    group.pages.push(page);
    groups.set(key, group);
  }
  for (const { publicationId, day, pages } of groups.values()) {
    const row = await daily(ctx, publicationId, day);
    if (!row) continue;
    const stops = [...row.stops];
    for (const index of pages) {
      while (stops.length <= index) stops.push(0);
      stops[index]++;
    }
    await ctx.db.patch(row._id, { stops });
  }
}
