import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { BookOpen, ChevronDown, Ellipsis, Keyboard, LibraryBig, Pencil } from "lucide-react";
import { useContext, useLayoutEffect } from "react";
import { useSidebar } from "@/components/ui/sidebar";
import { useEventCallback } from "@/hooks/use-event-callback";
import { Button } from "@/components/ui/button";
import { shortChapterTitle } from "@/lib/comic/format";
import {
  DropdownMenu, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useStory } from "../script/story-studio";
import { StudioCloudSave } from "../studio-cloud-save";
import { IconButton, StudioMenu } from "../studio-controls";
import type { StudioDialog } from "../studio-dialogs";
import { StudioSaveStatus } from "../studio-save-status";
import { ProjectMenuItems, type MenuActions } from "./project-menu-items";
import type { ProjectTools } from "./project-navigation";
import { ProjectTabContext } from "./project-tab";
import { revealActions, rowActionClass } from "./project-row-actions";
import { ChapterMenuContent } from "./studio-chapter-menu";
import { renameLabels } from "./studio-rename";

function NavigationItems({ openDialog }: Pick<MenuActions, "openDialog">) {
  return (
    <>
      <DropdownMenuItem render={<Link to="/mes-creations" />}>
        <LibraryBig /> Mes créations
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => openDialog("shortcuts")}>
        <Keyboard /> Raccourcis clavier
      </DropdownMenuItem>
    </>
  );
}

export function StudioProjectMenu({ tools, startChat, ...props }: MenuActions & { tools: ProjectTools; startChat: () => void }) {
  const { editor, save, preparing } = props;
  const { project, cloud } = save;
  const { isAuthenticated } = useConvexAuth();
  const { isMobile, setOpenMobile } = useSidebar();
  const tab = useContext(ProjectTabContext);
  const { chapterLists, targets } = useStory();
  const seriesId = project?.seriesId ?? project?.targetSeries ?? editor.comic.targetSeries;
  const series = useQuery(api.comicSeries.getMine, isAuthenticated && seriesId ? { seriesId } : "skip");
  const { title, pages } = editor.comic;
  const number = series ? project?.chapter ?? targets.linked ?? series.chapterCount + 1 : undefined;
  const suffix = project?.chapter !== undefined ? "" : project?.scheduledAt ? " · Programmé" : " · Brouillon";
  const name = targets.linked && !project?.chapter ? shortChapterTitle(title, "", targets.linked) : title;
  const label = series ? `Chapitre ${number}${name ? " · " + name : ""}${suffix}` : "Projet · " + title;
  const anchor = tools.target.parentElement;
  const side = isMobile ? "bottom" : "right";
  const open = tools.action === "menu" && editor.ready;
  const start = useEventCallback(startChat);
  useLayoutEffect(() => {
    if (tools.action !== "chat" || !editor.ready) return;
    tools.setAction();
    start();
    setOpenMobile(false);
  }, [tools, editor.ready, start, setOpenMobile]);

  function openDialog(dialog: StudioDialog) {
    setOpenMobile(false);
    props.openDialog(dialog);
  }
  function onPublish() {
    setOpenMobile(false);
    props.onPublish();
  }
  const actions = (
    <ProjectMenuItems {...props} chapter={number} openDialog={openDialog}
      onPublish={onPublish} onHistory={() => { setOpenMobile(false); props.onHistory(); }} />
  );

  return (
    <>
      <div className={"col-start-2 row-start-1 " + revealActions}>
        <DropdownMenu open={open} onOpenChange={value => tools.setAction(value ? "menu" : undefined)}>
          <DropdownMenuTrigger
            aria-busy={open && series && !chapterLists || undefined}
            render={<IconButton label={label} title={"Options · " + title} className={rowActionClass} disabled={!editor.ready} />}
          >
            <Ellipsis />
          </DropdownMenuTrigger>
          {open && (series ? (
            <ChapterMenuContent anchor={anchor} side={side} series={series} lists={chapterLists} projectId={cloud?.projectId}
              chapter={project?.chapter} title={title} scheduled={!!project?.scheduledAt}
              draftKey={editor.draftKey} pageCount={pages.length}
              onChoose={target => { setOpenMobile(false); tab?.openProject(target); }}>
              {actions}
            </ChapterMenuContent>
          ) : (
            <StudioMenu anchor={anchor} side={side} className="w-64 max-w-[calc(100vw-1rem)] rounded-xl [&_[role=menuitem]]:text-[13px]">
              {actions}
              <NavigationItems openDialog={openDialog} />
            </StudioMenu>
          ))}
        </DropdownMenu>
      </div>
      <div className="relative col-span-full row-start-2 -mt-1.5 min-w-0 pr-1 pb-1 pl-9">
        {series && (
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={"Série · " + series.title} title={series.title}
              render={<Button variant="ghost" className="h-6 max-w-full gap-1 rounded-md px-0 text-xs text-muted-foreground" />}>
              <span className="truncate">{series.title}</span>
              <span className="shrink-0">· Ch. {number}</span>
              <ChevronDown className="size-3" />
            </DropdownMenuTrigger>
            <StudioMenu anchor={anchor} side={side} className="w-56 rounded-xl [&_[role=menuitem]]:text-[13px]">
              <DropdownMenuItem onClick={() => openDialog({ rename: "series", series })}>
                <Pencil /> {renameLabels.series.action}
              </DropdownMenuItem>
              {!!series.publishedChapterCount && (
                <DropdownMenuItem render={<Link to="/series/$seriesId" params={{ seriesId: series._id }} />}>
                  <BookOpen /> Voir la série
                </DropdownMenuItem>
              )}
              <NavigationItems openDialog={openDialog} />
            </StudioMenu>
          </DropdownMenu>
        )}
        <div className="flex min-w-0 items-center gap-1">
          <StudioSaveStatus key={editor.draftKey} editor={editor} save={save} />
          <StudioCloudSave editor={editor} save={save} preparing={preparing} onPublish={onPublish} />
        </div>
      </div>
    </>
  );
}
