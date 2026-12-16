import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { legacyFullPage, showsLastPage } from "@my-better-t-app/backend/reading-position";
import { Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { ArrowRight, BookOpen } from "lucide-react";
import { useSyncExternalStore } from "react";
import { buttonVariants } from "@/components/ui/button";
import { parseProgress, readReaderValue, seriesProgressKey, subscribeToProgress } from "@/lib/comic/reading-progress";
import { cn } from "@/lib/utils";
import type { PublicationCardData, SeriesCardData } from "../comic-cards";
import { useReadingAccount } from "./use-reader-storage";

type Props = {
  series: Pick<SeriesCardData, "_id" | "chapterCount" | "webtoon"> & { latestChapter: number };
  chapters: PublicationCardData[];
  hasMore: boolean;
  className?: string;
};

export function SeriesReadLink({ series, chapters, hasMore, className }: Props) {
  const account = useReadingAccount(series._id);
  const key = seriesProgressKey(series._id);
  const raw = useSyncExternalStore(subscribeToProgress, () => account === null ? readReaderValue(key) : null, () => null);
  const local = parseProgress(raw);
  const saved = account === null ? local : account?.progress;
  const completedThrough = account === null ? local?.completedThrough : account?.completedThrough;
  const listed = chapters.find((chapter) => chapter._id === saved?.publicationId);
  // Une série longue peut avoir un marque-page au-delà des chapitres déjà chargés.
  const needSaved = !completedThrough || completedThrough >= series.latestChapter;
  const missing = needSaved && saved && !listed && hasMore ? saved.publicationId : undefined;
  const other = useQuery(api.comicPublications.get, missing ? { publicationId: missing } : "skip");
  const resume = listed ?? (other?.series?._id === series._id ? other : null);
  const legacyEnd = local && local.completedThrough === undefined && resume &&
    legacyFullPage(local) && showsLastPage(local, resume.pageCount);
  const through = legacyEnd ? resume.series?.chapter : completedThrough;
  const hasNext = through != null && through < series.latestChapter;
  const next = useQuery(api.comicReading.chapters, hasNext ? {
    publicationIds: [], after: [{ seriesId: series._id, chapter: through }],
  } : "skip");
  if (account === undefined || (hasNext && !next) || (missing && other === undefined)) return null;
  const upcoming = next?.[0];
  const publicationId = upcoming?.publicationId ?? resume?._id ?? chapters[0]?._id;
  if (!publicationId) return null;
  const number = upcoming?.chapter ?? resume?.series?.chapter ?? 1;
  const pages = upcoming?.pageCount ?? resume?.pageCount ?? 1;
  const page = upcoming ? 1 : Math.min((saved?.index ?? 0) + 1, pages);
  const started = !!(upcoming || resume);
  const replay = !!(resume && through && !upcoming);
  const showPosition = started && (!replay || pages > 1);
  const action = !started ? "Lire" : upcoming ? "Lire la suite" : replay ? "Relire" : "Reprendre";
  const firstRead = series.webtoon ? (series.chapterCount === 1 ? "Lire l’épisode" : "Lire le premier épisode") : series.chapterCount === 1 ? "Lire le chapitre" : "Lire le premier chapitre";
  const position = series.webtoon ? `Épisode ${number}` : `Chapitre ${number}${pages > 1 ? ` · Page ${page} sur ${pages}` : ""}`;
  const label = replay ? `Relire ${series.webtoon ? "l’épisode" : "le chapitre"} ${number}` : firstRead;
  const progressLabel = `${upcoming || replay ? action : "Reprendre la lecture"} ${position}`;
  return (
    <Link
      to="/publications/$publicationId" params={{ publicationId }}
      aria-label={showPosition ? progressLabel : label}
      className={cn(buttonVariants(), "bg-brand text-brand-foreground hover:bg-[#ff603c]", className)}
    >
      <BookOpen aria-hidden="true" strokeWidth={2.25} className="size-[19px]" />
      <span className="comic-type text-lg tracking-[0.01em] @max-[28rem]:text-base">
        {showPosition ? action : (
          <>
            <span className="@max-[23rem]:hidden">{label}</span>
            <span className="@min-[23rem]:hidden">{action}</span>
          </>
        )}
      </span>
      {showPosition && (
        <span className="skew-x-[9deg] text-xs font-bold tabular-nums">
          {series.webtoon ? "Ép." : "Ch."} {number}{!series.webtoon && pages > 1 && ` · p. ${page}/${pages}`}
        </span>
      )}
      <ArrowRight aria-hidden="true" strokeWidth={2.5} className="ml-1 size-[19px] motion-safe:transition-transform motion-safe:group-hover/button:translate-x-0.5 @max-[35rem]:hidden" />
    </Link>
  );
}
