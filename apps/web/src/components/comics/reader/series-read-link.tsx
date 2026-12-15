import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { Bookmark, BookOpen } from "lucide-react";
import { useSyncExternalStore } from "react";
import { buttonVariants } from "@/components/ui/button";
import { parseProgress, readReaderValue, seriesProgressKey } from "@/lib/comic/reading-progress";
import { cn } from "@/lib/utils";
import type { PublicationCardData, SeriesCardData } from "../comic-cards";
import { useReadingAccount } from "./use-reader-storage";

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener("pageshow", refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener("pageshow", refresh);
  };
}

type Props = {
  series: Pick<SeriesCardData, "_id" | "chapterCount">;
  chapters: PublicationCardData[];
  hasMore: boolean;
};

export function SeriesReadLink({ series, chapters, hasMore }: Props) {
  const account = useReadingAccount(series._id);
  const key = seriesProgressKey(series._id);
  const raw = useSyncExternalStore(subscribe, () => account === null ? readReaderValue(key) : null, () => null);
  const saved = account === null ? parseProgress(raw) : account?.progress;
  const listed = chapters.find((chapter) => chapter._id === saved?.publicationId);
  // Une série longue peut avoir un marque-page au-delà des chapitres déjà chargés.
  const missing = saved && !listed && hasMore ? saved.publicationId : undefined;
  const other = useQuery(api.comicPublications.get, missing ? { publicationId: missing } : "skip");
  if (account === undefined || (missing && other === undefined)) return null;
  const resume = listed ?? (other?.series?._id === series._id ? other : null);
  const chapter = resume ?? chapters[0];
  if (!chapter) return null;
  return (
    <Link
      to="/publications/$publicationId" params={{ publicationId: chapter._id }}
      className={cn(buttonVariants({ variant: "brand" }), "mb-[3px] h-11 gap-2 rounded-md px-4 text-sm font-semibold")}
    >
      {resume && saved ? (
        <>
          <Bookmark aria-hidden="true" className="size-[18px]" />
          <span className="flex flex-col text-left leading-tight">
            Reprendre la lecture
            <span className="text-xs font-medium">
              Chapitre {resume.series?.chapter ?? 1}
              {resume.pageCount > 1 && ` · Page ${Math.min(saved.index + 1, resume.pageCount)} sur ${resume.pageCount}`}
            </span>
          </span>
        </>
      ) : (
        <><BookOpen aria-hidden="true" /> {series.chapterCount === 1 ? "Lire le chapitre" : "Lire le premier chapitre"}</>
      )}
    </Link>
  );
}
