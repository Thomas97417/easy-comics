import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvex } from "convex/react";
import { PublishDialog } from "@/components/comics/creations/publish-dialog";
import { VersionHistory } from "@/components/comics/creations/version-history";
import type { StudioSave } from "@/hooks/use-studio-save";
import { CorrectionDialog } from "./correction-dialog";
import { ImportEpisodeDialog } from "./import-episode-dialog";
import { useContext, useState } from "react";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { ViewTabs } from "./views/view-tabs";
import type { StudioViews } from "./views/use-studio-views";
import type { Activity } from "./agent/conversations/activity";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { ProjectTabContext } from "./projects/project-tab";
import { AnnotateButton } from "./agent/annotations/button";
import { StudioAnnotationContext } from "./agent/annotations/mode";
import { StudioProjectMenu } from "./projects/studio-project-menu";
import type { RenameTarget } from "./projects/studio-rename";
import { StudioCloudSave } from "./studio-cloud-save";
import { StudioSaveStatus } from "./studio-save-status";

export type StudioDialog = "adapt" | "shortcuts" | "export" | "settings" | RenameTarget;

function ShowProjects() {
  const sidebar = useSidebar();
  return sidebar.isMobile || !sidebar.open ? <SidebarTrigger /> : null;
}

export function StudioHeader({
  editor,
  save,
  openDialog,
  views,
  activity,
}: {
  editor: ComicEditor;
  save: StudioSave;
  views: StudioViews;
  activity?: Activity;
  openDialog: (dialog: StudioDialog) => void;
}) {
  const annotations = useContext(StudioAnnotationContext);
  const [preparing, setPreparing] = useState(false);
  const tab = useContext(ProjectTabContext);
  const client = useConvex();
  const cloudProject = save.cloud;
  const id = cloudProject?.projectId;
  const { project, stale } = save;
  const [history, setHistory] = useState(false);
  const [publication, setPublication] = useState<NonNullable<typeof project>>();

  async function publish() {
    if (preparing) return;
    if (project?.scheduledAt) return setPublication(project);
    setPreparing(true);
    try {
      const saved = cloudProject && editor.isCloudCurrent ? cloudProject : await save.commit("publish");
      if (!saved) return;
      const projectId = "projectId" in saved ? saved.projectId : saved._id;
      // Après l’envoi HTTP, l’abonnement de l’atelier peut encore refléter la révision précédente.
      const confirmed = await client.query(api.comicProjects.getMine, { projectId, revision: saved.revision });
      if (!confirmed || confirmed.revision !== saved.revision) {
        toast.error("Le brouillon a changé sur le compte. Rouvrez le projet pour vérifier la version à publier.");
        return;
      }
      setPublication(confirmed);
    } catch {
      toast.error("Impossible de préparer la publication. Réessayez.");
    } finally {
      setPreparing(false);
    }
  }

  return (
    <header ref={annotations?.header} className="relative z-10 flex min-h-[60px] min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b bg-background px-3 py-2 @min-[850px]/studio:flex-nowrap @min-[1000px]/studio:px-4">
      <div className="flex min-w-0 flex-1 items-center gap-1">
        {tab && <ShowProjects />}
        <div className="min-w-0 flex-1">
          <StudioProjectMenu editor={editor} save={save} openDialog={openDialog} onHistory={() => setHistory(true)} />
          <StudioSaveStatus key={editor.draftKey} editor={editor} save={save} />
        </div>
      </div>
      <ViewTabs views={views} activity={activity} />
      <div className="flex shrink-0 items-center justify-end gap-2 @min-[1070px]/studio:flex-1">
        {annotations && (
          <AnnotateButton active={annotations.active} disabled={!editor.ready}
            onClick={() => {
              if (annotations.active) return annotations.finish();
              views.inspectCanvas();
              annotations.start();
            }} />
        )}
        <StudioCloudSave editor={editor} save={save} preparing={preparing} onPublish={() => void publish()} />
      </div>
      {history && project && <VersionHistory project={project} draft={editor.comic} modified={!editor.isCloudCurrent || stale} replace={save.replace} onClose={() => setHistory(false)} />}
      {publication && <PublishDialog project={publication} studio onClose={() => setPublication(undefined)} />}
      {tab?.correction && tab.correction.targetId === id && editor.ready &&
        <CorrectionDialog editor={editor} save={save} source={tab.correction.source} onClose={() => tab.setCorrection()} />}
      {editor.incoming && <ImportEpisodeDialog editor={editor} save={save} seriesId={project?.seriesId ?? editor.comic.targetSeries} />}
    </header>
  );
}
