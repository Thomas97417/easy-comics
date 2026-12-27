import { Check, LockKeyhole, Plus } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import {
  DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { shortChapterTitle } from "@/lib/comic/format";
import { newChapterSearch } from "@/lib/comic/studio-session";
import { cn } from "@/lib/utils";
import { StudioMenu } from "../studio-controls";
import type { StudioSearch } from "./project-tab";
import { StudioChapterDrafts } from "./studio-chapter-drafts";
import type { StudioChapterLists } from "./use-studio-chapter-lists";

type Props = {
  children?: ReactNode;
  series: OwnedSeries;
  projectId?: string;
  chapter?: number;
  draftKey: string;
  pageCount: number;
  title: string;
  scheduled: boolean;
};

type ContentProps = Props & Pick<ComponentProps<typeof StudioMenu>, "anchor" | "className"> & {
  lists?: StudioChapterLists;
  draftsOnly?: boolean;
  side?: "right" | "bottom";
  onChoose: (target: StudioSearch) => void;
  onCurrent?: () => void;
};

export function ChapterLabel({ number, title }: { number: number; title: string }) {
  return <>
    <span className="whitespace-nowrap text-muted-foreground tabular-nums">Ch. {number}</span>
    {title && ` · ${title}`}
  </>;
}

export function ChapterMenuContent({ children, series, projectId, chapter, title, scheduled, draftKey, pageCount,
  lists, onChoose, onCurrent, draftsOnly, anchor, side, className }: ContentProps) {
  const nextChapter = series.chapterCount + 1;
  const number = chapter ?? nextChapter;
  return (
    <StudioMenu anchor={anchor} side={side} className={cn(
      "flex w-80 max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-xl [&_[role=menuitem]]:text-[13px]",
      className,
    )}>
      <DropdownMenuGroup className="studio-scroll-area min-h-0 overflow-y-auto">
        {children}
        <DropdownMenuLabel className="truncate">{draftsOnly ? `Développer dans le chapitre ${nextChapter}` : series.title}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {!lists && <p role="status" className="p-2 text-xs text-muted-foreground">Chargement des chapitres…</p>}
        {!draftsOnly && lists?.chapters.results.map((item) => {
          const current = item.projectId === projectId;
          return (
            <DropdownMenuItem
              key={item.projectId}
              aria-current={current || undefined}
              className="gap-2.5 aria-current:bg-muted aria-current:font-semibold"
              onClick={() => current ? onCurrent?.() : onChoose({ projet: item.projectId })}
            >
              <span className="min-w-0 flex-1 wrap-anywhere">
                <ChapterLabel number={item.chapter} title={shortChapterTitle(current ? title : item.title, series.title, item.chapter)} />
              </span>
              {item.isPrivate && <LockKeyhole aria-label="Privé" className="size-3.5 text-muted-foreground" />}
              {current && <Check className="size-4 text-primary" aria-label="Chapitre actif" />}
            </DropdownMenuItem>
          );
        })}
        {scheduled && (
          <DropdownMenuItem aria-current="true" onClick={onCurrent} className="bg-muted font-semibold">
            <span className="min-w-0 flex-1 wrap-anywhere">
              <ChapterLabel number={number} title={shortChapterTitle(title, series.title, number)} />
            </span>
            <span className="text-[11px] text-muted-foreground">Programmé</span>
            <Check className="size-4 text-primary" aria-label="Chapitre actif" />
          </DropdownMenuItem>
        )}
        {!draftsOnly && lists && (lists.chapters.status === "CanLoadMore" || lists.chapters.status === "LoadingMore") && (
          <DropdownMenuItem closeOnClick={false} disabled={lists.chapters.status === "LoadingMore"} onClick={lists.chapters.loadMore}>
            {lists.chapters.status === "LoadingMore" ? "Chargement…" : "Afficher plus de chapitres"}
          </DropdownMenuItem>
        )}
        {lists && <StudioChapterDrafts
          series={series} lists={lists} onChoose={onChoose} onCurrent={onCurrent}
          current={chapter === undefined && !scheduled ? { draftKey, projectId, title, pageCount } : undefined}
        />}
      </DropdownMenuGroup>
      <DropdownMenuSeparator className="my-1 shrink-0" />
      <DropdownMenuItem
        className="shrink-0 font-semibold"
        onClick={() => onChoose(newChapterSearch(series))}
      >
        <Plus aria-hidden="true" className="text-primary" /> Nouveau chapitre
        <span aria-hidden="true" className="ml-auto font-medium text-muted-foreground">Ch. {nextChapter}</span>
      </DropdownMenuItem>
    </StudioMenu>
  );
}
