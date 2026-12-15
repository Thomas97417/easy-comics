import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { legacyFullPage, showsLastPage } from "@my-better-t-app/backend/reading-position";
import { Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { Bookmark, BookOpen } from "lucide-react";
import { useSyncExternalStore } from "react";
import { buttonVariants } from "@/components/ui/button";
import { parseProgress, readReaderValue, seriesProgressKey, subscribeToProgress } from "@/lib/comic/reading-progress";
import { cn } from "@/lib/utils";
import type { PublicationCardData, SeriesCardData } from "../comic-cards";
import { useReadingAccount } from "./use-reader-storage";

type Props = {
  series: Pick<SeriesCardData, "_id" | "chapterCount"> & { latestChapter: number };
  chapters: PublicationCardData[];
  hasMore: boolean;
};

export function SeriesReadLink({ series, chapters, hasMore }: Props) {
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
  return (
    <Link
      to="/publications/$publicationId" params={{ publicationId }}
      className={cn(buttonVariants({ variant: "brand" }), "mb-[3px] h-11 gap-2 rounded-md px-4 text-sm font-semibold")}
    >
      {upcoming || resume ? (
        <>
          <Bookmark aria-hidden="true" className="size-[18px]" />
          <span className="flex flex-col text-left leading-tight">
            {upcoming ? "Lire la suite" : through ? "Relire" : "Reprendre la lecture"}
            <span className="text-xs font-medium">
              Chapitre {number}{pages > 1 && ` · Page ${page} sur ${pages}`}
            </span>
          </span>
        </>
      ) : (
        <><BookOpen aria-hidden="true" /> {series.chapterCount === 1 ? "Lire le chapitre" : "Lire le premier chapitre"}</>
      )}
    </Link>
  );
}
