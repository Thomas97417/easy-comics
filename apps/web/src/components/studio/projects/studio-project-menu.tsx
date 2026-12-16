import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { BookOpen, ChevronDown, ChevronRight, Keyboard, LibraryBig, Pencil, Send, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { cn } from "@/lib/utils";
import { StudioMenu } from "../studio-controls";
import type { StudioDialog } from "../studio-header";
import { StudioChapterMenu } from "./studio-chapter-menu";

type Props = {
  editor: ComicEditor;
  projectId?: string;
  openDialog: (dialog: StudioDialog) => void;
};

export function StudioProjectMenu({ editor, projectId, openDialog }: Props) {
  const { isAuthenticated } = useConvexAuth();
  const project = useQuery(api.comicProjects.getMine, isAuthenticated && projectId ? { projectId } : "skip");
  const seriesId = project?.seriesId ?? project?.targetSeries ?? editor.comic.targetSeries;
  const series = useQuery(api.comicSeries.getMine, isAuthenticated && seriesId ? { seriesId } : "skip");
  const title = series?.title ?? editor.comic.title;

  return (
    <div data-series={series ? "" : undefined} className="@container min-w-0 flex-1">
      <div className={cn("flex min-w-0 items-center", series && "flex-col items-start @xs:flex-row @xs:items-center @xs:gap-1")}>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`${series ? "Série" : "Projet"} · ${title}`}
            title={title}
            render={
              <Button
                type="button" variant="ghost" disabled={!editor.ready}
                className={cn(
                  "h-8 max-w-full min-w-0 shrink gap-1 rounded-md px-1.5 text-xs font-semibold @xs:gap-2 @xs:px-2 @xs:text-[13px]",
                  series && "h-[22px] @xs:h-8 @xs:max-w-[44%]",
                )}
              />
            }
          >
            <span className="truncate">{title}</span>
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </DropdownMenuTrigger>
          <StudioMenu>
            {!!series?.publishedChapterCount && (
              <DropdownMenuItem render={<Link to="/series/$seriesId" params={{ seriesId: series._id }} />}>
                <BookOpen /> Voir la série
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => openDialog("rename")}>
              <Pencil /> Renommer le projet
            </DropdownMenuItem>
            {!editor.comic.webtoon && (
              <DropdownMenuItem onClick={() => openDialog("adapt")}>
                <Smartphone /> Adapter en webtoon
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link to="/mes-creations" />}>
              <LibraryBig /> Mes créations
            </DropdownMenuItem>
            {projectId && (
              <DropdownMenuItem render={<Link to="/mes-creations" search={{ publier: projectId }} />}>
                <Send /> Voir les options de publication
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => openDialog("shortcuts")}>
              <Keyboard /> Raccourcis clavier
            </DropdownMenuItem>
          </StudioMenu>
        </DropdownMenu>
        {series && (
          <>
            <ChevronRight className="hidden size-3.5 shrink-0 text-muted-foreground/60 @xs:block" aria-hidden="true" />
            <StudioChapterMenu
              series={series} projectId={projectId} chapter={project?.chapter}
              title={editor.comic.title} scheduled={!!project?.scheduledAt}
              draftKey={editor.draftKey} pageCount={editor.comic.pages.length}
            />
          </>
        )}
      </div>
    </div>
  );
}
