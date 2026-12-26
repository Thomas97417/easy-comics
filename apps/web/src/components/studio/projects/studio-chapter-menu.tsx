import { Check, ChevronDown, LockKeyhole, Plus } from "lucide-react";
import { type ReactNode, useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { newChapterSearch } from "@/lib/comic/studio-session";
import { StudioMenu } from "../studio-controls";
import { ProjectTabContext, type StudioSearch } from "./project-tab";
import { StudioChapterDrafts } from "./studio-chapter-drafts";
import { useStory } from "../script/story-studio";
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

export function StudioChapterMenu(props: Props) {
  const { series, chapter, title, scheduled } = props;
  const tab = useContext(ProjectTabContext);
  const [open, setOpen] = useState(false);
  const { chapterLists: lists } = useStory();
  const nextChapter = series.chapterCount + 1;
  const number = chapter ?? nextChapter;
  const draft = scheduled ? "Programmé" : "Brouillon";
  const label = `Chapitre ${number} · ${title}${chapter === undefined ? " · " + draft : ""}`;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label={label} title={label}
        aria-busy={open && !lists || undefined}
        render={
          <Button
            type="button" variant="ghost"
            className="h-7 min-w-0 shrink gap-1 rounded-md px-1.5 text-xs font-semibold @xs:gap-1.5 @xs:text-[13px] @md:text-sm"
          />
        }
      >
        <span className="shrink-0">
          <span className="hidden @md:inline">Chapitre </span><span className="@md:hidden">Ch. </span>{number}
        </span>
        <span className="text-muted-foreground" aria-hidden="true">·</span>
        <span className="truncate">{title}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      {/* L’éditeur masqué suspend les animations. Démonter le menu avant le changement d’onglet. */}
      {open && <ChapterMenuContent {...props} lists={lists} onChoose={target => tab?.openProject(target)} />}
    </DropdownMenu>
  );
}

type ContentProps = Props & {
  lists?: StudioChapterLists;
  draftsOnly?: boolean;
  onChoose: (target: StudioSearch) => void;
  onCurrent?: () => void;
};

export function ChapterMenuContent({ children, series, projectId, chapter, title, scheduled, draftKey, pageCount,
  lists, onChoose, onCurrent, draftsOnly }: ContentProps) {
  const nextChapter = series.chapterCount + 1;
  const number = chapter ?? nextChapter;
  return (
    <StudioMenu className="flex w-80 max-w-[calc(100vw-1rem)] flex-col overflow-hidden">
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
              <span className="shrink-0 text-muted-foreground tabular-nums">Ch. {item.chapter}</span>
              <span className="min-w-0 flex-1 wrap-anywhere">{current ? title : item.title}</span>
              {item.isPrivate && <LockKeyhole aria-label="Privé" className="size-3.5 text-muted-foreground" />}
              {current && <Check className="size-4 text-primary" aria-label="Chapitre actif" />}
            </DropdownMenuItem>
          );
        })}
        {scheduled && (
          <DropdownMenuItem aria-current="true" onClick={onCurrent} className="bg-muted font-semibold">
            <span className="shrink-0 text-muted-foreground">Ch. {number}</span>
            <span className="min-w-0 flex-1 wrap-anywhere">{title}</span>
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
