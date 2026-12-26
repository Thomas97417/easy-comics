import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import type { PaginatedQueryItem } from "convex/react";
import type { ReactNode } from "react";
import { ArrowRight, BookOpen, GalleryVertical } from "lucide-react";
import { PortraitCover } from "@/components/comics/publication-portrait";
import { clamp } from "@/lib/comic/geometry";
import { cn } from "@/lib/utils";

export type Reading = PaginatedQueryItem<typeof api.comicReading.list>;
const progressBar = "block h-1 appearance-none accent-brand [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-brand";

export function ReadingCard({ item, list = false, children }: { item: Reading; list?: boolean; children?: ReactNode }) {
  const { seriesId, publicationId, cover, title, chapterTitle, chapter, chapterCount, pageCount } = item;
  const page = Math.min(item.index + 1, pageCount);
  const chapterLabel = `Chapitre ${chapter}${chapterCount ? ` sur ${chapterCount}` : ""}`;
  const pageLabel = item.webtoon ? "Webtoon" : pageCount > 1 ? `Page ${page} sur ${pageCount}` : undefined;
  // Chaque chapitre occupe la même portion de la barre. Si des numéros
  // manquent, seule la progression dans le chapitre courant est connue.
  // Sur une dernière planche encore en cours, ne compter que la partie déjà parcourue.
  const finalPage = page === pageCount && (!chapterCount || chapter === chapterCount);
  const pagesRead = item.webtoon || finalPage ? page - 1 + clamp(item.pageOffset ?? 0, 0, 1) : page;
  const value = (chapterCount ? chapter - 1 : 0) + (item.completedThrough ? 0 : pagesRead / pageCount);
  const action = item.isNewChapter ? "Lire la suite" : "Reprendre";
  const news = "Nouveau chapitre";
  const label = item.isNewChapter ? `Lire la suite de ${title}, ${news}` : `Reprendre ${title}`;

  const ChapterIcon = item.webtoon ? GalleryVertical : BookOpen;
  const max = chapterCount ?? 1;
  const percent = Math.floor(100 * value / max);
  const progress = `${percent} % ${chapterCount ? "de la série" : "du chapitre"}`;
  const position = [chapterLabel, pageLabel, progress].filter(Boolean).join(", ");
  const showPage = !item.webtoon && pageCount > 1 && !item.isNewChapter;

  if (list) return (
    <li className="flex items-center gap-3 px-3 sm:gap-5 sm:px-5">
      <Link to="/publications/$publicationId" params={{ publicationId }} aria-label={`${label}, ${position}`}
        className="group flex min-w-0 flex-1 items-center gap-3 rounded-md py-3 sm:gap-5">
        <PortraitCover cover={cover} series className="w-14 shrink-0 rounded-md sm:w-16" />
        <div className="min-w-0 flex-1">
          <h3 id={`reading-${seriesId}`} className="truncate text-sm font-bold group-hover:text-primary sm:text-base">{title}</h3>
          <p className="mt-1 truncate text-xs text-muted-foreground sm:text-sm">
            {item.isNewChapter ? `${news} · ` : ""}{chapterLabel}{showPage && ` · p. ${page}`}
          </p>
          <div className="mt-1 flex max-w-64 items-center gap-2 text-xs font-medium tabular-nums">
            <progress aria-labelledby={`reading-${seriesId}`} aria-valuetext={position} value={value} max={max}
              className={cn(progressBar, "min-w-0 flex-1 overflow-hidden rounded-full bg-border")} />
            {percent} %
          </div>
        </div>
        <span className="hidden items-center gap-1 text-[13px] font-bold text-primary sm:flex">
          {action}<ArrowRight className="size-4" aria-hidden="true" />
        </span>
      </Link>
      {children}
    </li>
  );

  return (
    <li className="@container relative min-w-0">
      <Link
        to="/publications/$publicationId" params={{ publicationId }}
        aria-label={`${label}, ${position}`}
        className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card motion-safe:transition-[translate,border-color,box-shadow] motion-safe:duration-200 hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring motion-safe:hover:-translate-y-1 motion-safe:hover:shadow-md"
      >
        <div className="relative">
          <PortraitCover cover={cover} series className="aspect-[5/6] rounded-none border-0 max-sm:aspect-[5/6]" />
          <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/95 via-black/50 to-transparent px-3 pt-12 pb-3.5 text-xs font-semibold text-white tabular-nums @max-[10rem]:px-2 @min-[12rem]:text-[13px]">
            {item.isNewChapter ? (
              <span className="mb-1.5 inline-block rounded bg-brand px-2 py-1 text-[11px] font-bold text-brand-foreground @max-[10rem]:text-[10px]">{news}</span>
            ) : item.webtoon && (
              <span className="mb-1.5 inline-block rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase">Webtoon</span>
            )}
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <ChapterIcon className="size-3.5 shrink-0 @max-[10rem]:hidden" aria-hidden="true" />
                <span className="truncate" title={chapterLabel}>
                  <span className="@max-[12rem]:hidden">Chapitre </span><span className="@min-[12rem]:hidden">Ch. </span>
                  {chapter}{chapterCount ? ` / ${chapterCount}` : ""}
                </span>
              </span>
              <span className="shrink-0" title={progress}>{percent} %</span>
            </div>
          </div>
          <progress
            aria-labelledby={`reading-${seriesId}`} aria-valuetext={position}
            value={value} max={max}
            className={cn(progressBar, "absolute inset-x-0 bottom-0 w-full bg-white/25")}
          />
        </div>
        <div className="flex flex-1 flex-col p-3 @max-[10rem]:p-2.5 @min-[12rem]:p-3.5">
          <h3 id={`reading-${seriesId}`} title={title}
            className="line-clamp-2 text-[15px] leading-tight font-bold tracking-tight wrap-anywhere group-hover:text-primary @min-[12rem]:text-[17px]">
            {title}
          </h3>
          {chapterTitle !== title && <p title={chapterTitle} className="mt-1 truncate text-xs text-muted-foreground @min-[12rem]:text-[13px]">{chapterTitle}</p>}
          <div className="mt-auto flex items-center gap-1.5 pt-4 pr-0.5 text-xs font-bold text-primary @min-[12rem]:text-[13px]">
            <span>{action}</span>
            {showPage && (
              <span title={pageLabel} className="text-xs font-medium whitespace-nowrap text-muted-foreground tabular-nums">
                · p. {page}
              </span>
            )}
            <ArrowRight aria-hidden="true" className={cn(
              "ml-auto size-4 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5",
              showPage && "@max-[10rem]:hidden",
            )} />
          </div>
        </div>
      </Link>
      {children}
    </li>
  );
}
