import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { BookOpen, ChevronDown, ChevronRight, CloudUpload, Download, History, Keyboard, LibraryBig, Pencil, Settings2, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import { cn } from "@/lib/utils";
import { StudioMenu } from "../studio-controls";
import type { StudioDialog } from "../studio-header";
import { StudioChapterMenu } from "./studio-chapter-menu";
import { renameLabels, type RenameTarget } from "./studio-rename";

type Props = {
  editor: ComicEditor;
  save: StudioSave;
  onHistory: () => void;
  openDialog: (dialog: StudioDialog) => void;
};

function ChapterActions({ editor, save, openDialog, onHistory, inSeries }: Props & { inSeries: boolean }) {
  const target: RenameTarget = inSeries ? {
    rename: "chapter",
    online: !!save.project?.publicationId && !save.project.publicationIsPrivate,
    scheduled: !!save.project?.scheduledAt,
  } : { rename: "project" };
  const canSave = save.project && !editor.isCloudCurrent && !save.stale && !save.problem;
  return (
    <>
      {save.project && (
        <DropdownMenuItem onClick={onHistory}>
          <History /> Historique des versions
        </DropdownMenuItem>
      )}
      {canSave && (
        <DropdownMenuItem disabled={editor.savingToCloud} onClick={() => void save.commit("manual")}>
          <CloudUpload /> Enregistrer maintenant
        </DropdownMenuItem>
      )}
      {save.project && !save.problem && !save.stale && (
        <p className="px-2 py-1.5 text-xs text-muted-foreground">Enregistrement automatique sur votre compte</p>
      )}
      {save.project && <DropdownMenuSeparator className="my-1" />}
      <DropdownMenuItem onClick={() => openDialog(target)}>
        <Pencil /> {renameLabels[target.rename].action}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => openDialog("settings")}>
        <Settings2 /> Paramètres du projet
      </DropdownMenuItem>
      {!editor.comic.webtoon && (
        <DropdownMenuItem onClick={() => openDialog("adapt")}>
          <Smartphone /> Adapter en webtoon
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onClick={() => openDialog("export")}>
        <Download /> Exporter
      </DropdownMenuItem>
      <DropdownMenuSeparator className="my-1" />
    </>
  );
}

export function StudioProjectMenu(props: Props) {
  const { editor, save: { project, cloud }, openDialog } = props;
  const { isAuthenticated } = useConvexAuth();
  const seriesId = project?.seriesId ?? project?.targetSeries ?? editor.comic.targetSeries;
  const series = useQuery(api.comicSeries.getMine, isAuthenticated && seriesId ? { seriesId } : "skip");
  const title = series?.title ?? editor.comic.title;

  return (
    <div className="@container flex min-w-0 items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`${series ? "Série" : "Projet"} · ${title}`}
          title={title}
          render={
            <Button
              type="button" variant="ghost" disabled={!editor.ready}
              className={cn(
                "h-7 max-w-full min-w-0 shrink gap-1 rounded-md px-1.5 text-sm font-semibold sm:px-2",
                series && "max-w-[40%] text-xs text-muted-foreground @md:text-[13px]",
              )}
            />
          }
        >
          <span className="truncate">{title}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </DropdownMenuTrigger>
        <StudioMenu className="max-w-[calc(100vw-1rem)]">
          {series ? (
            <DropdownMenuItem onClick={() => openDialog({ rename: "series", series })}>
              <Pencil /> {renameLabels.series.action}
            </DropdownMenuItem>
          ) : <ChapterActions {...props} inSeries={false} />}
          {!!series?.publishedChapterCount && (
            <DropdownMenuItem render={<Link to="/series/$seriesId" params={{ seriesId: series._id }} />}>
              <BookOpen /> Voir la série
            </DropdownMenuItem>
          )}
          <DropdownMenuItem render={<Link to="/mes-creations" />}>
            <LibraryBig /> Mes créations
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openDialog("shortcuts")}>
            <Keyboard /> Raccourcis clavier
          </DropdownMenuItem>
        </StudioMenu>
      </DropdownMenu>
      {series && (
        <>
          <ChevronRight className="hidden size-3.5 shrink-0 text-muted-foreground @xs:block" aria-hidden="true" />
          <StudioChapterMenu
            series={series} projectId={cloud?.projectId} chapter={project?.chapter}
            title={editor.comic.title} scheduled={!!project?.scheduledAt}
            draftKey={editor.draftKey} pageCount={editor.comic.pages.length}
          >
            <ChapterActions {...props} inSeries />
          </StudioChapterMenu>
        </>
      )}
    </div>
  );
}
