import { Check, ChevronDown, LockKeyhole, Plus } from "lucide-react";
import { useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRouteList } from "@/hooks/use-route-list";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { studioChapters } from "@/lib/comic/route-lists";
import { newChapterSearch } from "@/lib/comic/studio-session";
import { StudioMenu } from "../studio-controls";
import { ProjectTabContext } from "./project-tab";
import { StudioChapterDrafts } from "./studio-chapter-drafts";

type Props = {
  series: OwnedSeries;
  projectId?: string;
  chapter?: number;
  draftKey: string;
  pageCount: number;
  title: string;
  scheduled: boolean;
};

export function StudioChapterMenu({ series, projectId, chapter, title, scheduled, draftKey, pageCount }: Props) {
  const tab = useContext(ProjectTabContext);
  const [open, setOpen] = useState(false);
  const { results, status, loadMore } = useRouteList(studioChapters, open ? { seriesId: series._id } : "skip");
  const nextChapter = series.chapterCount + 1;
  const number = chapter ?? nextChapter;
  const draft = scheduled ? "Programmé" : "Brouillon";
  const label = `Chapitre ${number} · ${title}${chapter === undefined ? " · " + draft : ""}`;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label={label} title={label}
        render={
          <Button
            type="button" variant="ghost"
            className="h-[22px] max-w-full min-w-0 gap-1 rounded-md px-1.5 text-[11px] @xs:h-8 @xs:gap-1.5 @xs:px-2 @xs:text-xs @lg:text-[13px]"
          />
        }
      >
        <span className="shrink-0 text-muted-foreground">
          <span className="hidden @md:inline">Chapitre </span><span className="@md:hidden">Ch. </span>{number}
        </span>
        <span className="text-muted-foreground" aria-hidden="true">·</span>
        <span className="truncate">{title}</span>
        {chapter === undefined && <span className="hidden text-[10px] text-muted-foreground @xl:inline">{draft}</span>}
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      {/* L’éditeur masqué suspend les animations. Démonter le menu avant le changement d’onglet. */}
      {open && (
        <StudioMenu className="flex w-80 max-w-[calc(100vw-1rem)] flex-col overflow-hidden">
          <DropdownMenuGroup className="studio-scroll-area min-h-0 overflow-y-auto">
            <DropdownMenuLabel className="truncate">{series.title}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {status === "LoadingFirstPage" && <p role="status" className="p-2 text-xs text-muted-foreground">Chargement des chapitres…</p>}
            {results.map((item) => {
              const current = item.projectId === projectId;
              return (
                <DropdownMenuItem
                  key={item.projectId}
                  aria-current={current || undefined}
                  className="gap-2.5 aria-current:bg-muted aria-current:font-semibold"
                  onClick={() => { if (!current) tab?.openProject({ projet: item.projectId }); }}
                >
                  <span className="shrink-0 text-muted-foreground tabular-nums">Ch. {item.chapter}</span>
                  <span className="min-w-0 flex-1 wrap-anywhere">{current ? title : item.title}</span>
                  {item.isPrivate && <LockKeyhole aria-label="Privé" className="size-3.5 text-muted-foreground" />}
                  {current && <Check className="size-4 text-primary" aria-label="Chapitre actif" />}
                </DropdownMenuItem>
              );
            })}
            {scheduled && (
              <DropdownMenuItem aria-current="true" className="bg-muted font-semibold">
                <span className="shrink-0 text-muted-foreground">Ch. {number}</span>
                <span className="min-w-0 flex-1 wrap-anywhere">{title}</span>
                <span className="text-[11px] text-muted-foreground">{draft}</span>
                <Check className="size-4 text-primary" aria-label="Chapitre actif" />
              </DropdownMenuItem>
            )}
            {(status === "CanLoadMore" || status === "LoadingMore") && (
              <DropdownMenuItem closeOnClick={false} disabled={status === "LoadingMore"} onClick={loadMore}>
                {status === "LoadingMore" ? "Chargement…" : "Afficher plus de chapitres"}
              </DropdownMenuItem>
            )}
            <StudioChapterDrafts
              key={series._id} series={series}
              current={chapter === undefined && !scheduled ? { draftKey, projectId, title, pageCount } : undefined}
            />
          </DropdownMenuGroup>
          <DropdownMenuSeparator className="my-1 shrink-0" />
          <DropdownMenuItem
            className="shrink-0 font-semibold"
            onClick={() => tab?.openProject(newChapterSearch(series))}
          >
            <Plus aria-hidden="true" className="text-primary" /> Nouveau chapitre
            <span aria-hidden="true" className="ml-auto font-medium text-muted-foreground">Ch. {nextChapter}</span>
          </DropdownMenuItem>
        </StudioMenu>
      )}
    </DropdownMenu>
  );
}
