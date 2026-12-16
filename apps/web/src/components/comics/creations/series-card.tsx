import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowUpRight, BookOpen, Layers3, PencilLine, Plus } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import { Thumbnail } from "@/components/thumbnail";
import { Button } from "@/components/ui/button";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { comicChapters, comicStatsTitle } from "@/lib/comic/format";
import { newChapterSearch } from "@/lib/comic/studio-session";

type Props = { series: OwnedSeries; onEdit: (series: OwnedSeries) => void };

export function OwnedSeriesCard({ series, onEdit }: Props) {
  const navigate = useNavigate();
  const { _id, title, cover, chapterCount, publishedChapterCount, tags, webtoon } = series;

  function newChapter() {
    void navigate({ to: "/atelier", search: newChapterSearch(series) });
  }

  return (
    <li className="@container/entry relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl border bg-card p-3 motion-safe:transition-colors has-[a:hover]:border-primary/40 has-[a:focus-visible]:border-ring">
      <Thumbnail
        src={cover} fallback={<Layers3 aria-hidden="true" className="size-6" />}
        className="relative min-h-23 w-17 self-stretch rounded-lg bg-muted text-muted-foreground ring-1 ring-foreground/10 [&>img]:absolute [&>img]:object-top @min-[18rem]/entry:row-span-2 @min-[18rem]/entry:w-20 @min-[21rem]/entry:w-22"
      />
      <div className="min-w-0">
        <h3 title={title} className="text-[17px] leading-tight font-bold tracking-tight wrap-anywhere">
          {publishedChapterCount ? (
            <Link
              to="/series/$seriesId" params={{ seriesId: _id }} title={comicStatsTitle({ chapterCount })}
              className="group flex items-start gap-1.5 hover:text-primary after:absolute after:inset-0 after:rounded-xl"
            >
              <span className="line-clamp-2 min-w-0 flex-1">{title}</span>
              <ArrowUpRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
            </Link>
          ) : <span className="line-clamp-2">{title}</span>}
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="size-3.5" aria-hidden="true" />
            <CompactCount count={chapterCount} format={comicChapters} />
          </span>
          <span aria-hidden="true">·</span>
          {webtoon ? "Webtoon" : "Planches"}
        </p>
        {!!tags?.length && (
          <div className="mt-2 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span key={tag} className="rounded-md bg-foreground/[0.065] px-1.5 py-0.5 text-[11px] leading-4 font-medium text-foreground/80 @max-[21rem]/entry:px-[5px]">
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="relative flex items-center gap-2 self-end @max-[18rem]/entry:col-span-full">
        <Button
          type="button" variant="ghost" title={`Créer le chapitre ${chapterCount + 1}`}
          aria-label={`Nouveau chapitre pour « ${title} » (chapitre ${chapterCount + 1})`}
          onClick={newChapter}
          className="h-9 flex-1 rounded-md bg-accent px-2 text-[13px] font-semibold text-accent-foreground transition-colors hover:bg-brand hover:text-brand-foreground dark:hover:bg-brand"
        >
          <Plus aria-hidden="true" strokeWidth={2.5} /> Nouveau chapitre
        </Button>
        <Button
          type="button" variant="outline" size="icon-lg" className="rounded-md"
          title="Modifier la série" aria-label={`Modifier la série ${title}`} onClick={() => onEdit(series)}
        >
          <PencilLine aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}
