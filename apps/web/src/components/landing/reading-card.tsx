import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import type { PaginatedQueryItem } from "convex/react";
import { ArrowRight, BookOpen } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { clamp } from "@/lib/comic/geometry";
import { cn } from "@/lib/utils";

export type Reading = PaginatedQueryItem<typeof api.comicReading.list>;

export function ReadingCard({ item }: { item: Reading }) {
  const { seriesId, publicationId, cover, title, chapterTitle, chapter, chapterCount, pageCount } = item;
  const page = Math.min(item.index + 1, pageCount);
  const chapterLabel = `${item.webtoon ? "Épisode" : "Chapitre"} ${chapter}${chapterCount ? ` sur ${chapterCount}` : ""}`;
  const pageLabel = item.webtoon ? "Webtoon" : `Page ${page} sur ${pageCount}`;
  // Chaque chapitre occupe la même portion de la barre. Si des numéros
  // manquent, seule la progression dans le chapitre courant est connue.
  // Sur une dernière planche encore en cours, ne compter que la partie déjà parcourue.
  const finalPage = page === pageCount && (!chapterCount || chapter === chapterCount);
  const pagesRead = item.webtoon || finalPage ? page - 1 + clamp(item.pageOffset ?? 0, 0, 1) : page;
  const value = (chapterCount ? chapter - 1 : 0) + (item.completedThrough ? 0 : pagesRead / pageCount);
  const action = item.isNewChapter ? "Lire la suite" : "Reprendre";
  const news = item.webtoon ? "Nouvel épisode" : "Nouveau chapitre";
  const label = item.isNewChapter ? `Lire la suite de ${title}, ${news}` : `Reprendre ${title}`;

  return (
    <li className="@container">
      <Link
        to="/publications/$publicationId" params={{ publicationId }}
        aria-label={`${label}, ${chapterLabel}, ${pageLabel}`}
        className="group flex h-full min-h-36 overflow-hidden rounded-xl border bg-card motion-safe:transition-colors hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <div className="relative grid w-[27%] max-w-32 shrink-0 place-items-center overflow-hidden bg-muted text-muted-foreground">
          {cover ? (
            <img src={cover} alt="" decoding="async" className="absolute inset-0 size-full object-cover object-top motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105" />
          ) : <BookOpen className="size-7" aria-hidden="true" />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-2.5 px-4 py-3 @sm:px-6 @3xl:flex-row @3xl:items-center @3xl:justify-between @3xl:gap-8 @3xl:px-8">
          <div className="min-w-0 @3xl:flex-1">
            {item.isNewChapter && <p className="mb-1 text-xs font-semibold text-primary">{news}</p>}
            <h3 id={`reading-${seriesId}`} className="line-clamp-2 text-lg leading-tight font-bold tracking-tight wrap-anywhere group-hover:text-primary @3xl:text-2xl">
              {title}
            </h3>
            {chapterTitle !== title && <p className="mt-1 hidden truncate text-sm text-muted-foreground @3xl:block">{chapterTitle}</p>}
          </div>
          <div className="space-y-2 @3xl:w-[36%]">
            <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-xs font-medium tabular-nums @sm:text-sm">
              <span className="hidden @sm:inline">{chapterLabel}</span>
              <span className="@sm:hidden">{item.webtoon ? "Ép." : "Ch."} {chapter}{chapterCount && ` / ${chapterCount}`}</span>
              <span className="text-muted-foreground">{pageLabel}</span>
            </div>
            <progress
              aria-labelledby={`reading-${seriesId}`} aria-valuetext={`${chapterLabel}, ${pageLabel}`}
              value={value} max={chapterCount ?? 1}
              className="block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-border accent-brand [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-brand"
            />
          </div>
          <span className={cn(
            buttonVariants({ variant: "brand" }),
            "h-11 gap-2 rounded-md px-5 text-sm font-semibold",
            "@max-3xl:h-auto @max-3xl:justify-start @max-3xl:border-0 @max-3xl:bg-transparent! @max-3xl:px-0 @max-3xl:text-primary @max-3xl:shadow-none",
          )}>
            {action}
            <ArrowRight aria-hidden="true" className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
          </span>
        </div>
      </Link>
    </li>
  );
}
