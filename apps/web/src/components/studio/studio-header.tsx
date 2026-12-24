import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvex } from "convex/react";
import { PublishDialog } from "@/components/comics/creations/publish-dialog";
import { VersionHistory } from "@/components/comics/creations/version-history";
import { useStudioSave } from "@/hooks/use-studio-save";
import { CorrectionDialog } from "./correction-dialog";
import { ImportEpisodeDialog } from "./import-episode-dialog";
import { useContext, useState } from "react";
import { Eye, ScrollText } from "lucide-react";
import { BrandLink } from "@/components/brand-link";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { ProjectTabContext } from "./projects/project-tab";
import { AnnotateButton } from "./agent/annotations/button";
import { StudioAnnotationContext } from "./agent/annotations/mode";
import { StudioProjectMenu } from "./projects/studio-project-menu";
import type { RenameTarget } from "./projects/studio-rename";
import { StudioCloudSave } from "./studio-cloud-save";
import { StudioSaveStatus } from "./studio-save-status";

export type StudioDialog = "adapt" | "preview" | "script" | "shortcuts" | "export" | "settings" | RenameTarget;

export function StudioHeader({
  editor,
  openDialog,
}: {
  editor: ComicEditor;
  openDialog: (dialog: StudioDialog) => void;
}) {
  const annotations = useContext(StudioAnnotationContext);
  const [preparing, setPreparing] = useState(false);
  const tab = useContext(ProjectTabContext);
  const ownerId = tab?.ownerId;
  const client = useConvex();
  const save = useStudioSave(editor, ownerId);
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
    <header ref={annotations?.header} className="relative z-10 flex min-w-0 flex-col justify-center gap-2 border-b bg-background px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 sm:py-1.5">
      <div className="flex min-w-0 items-center gap-2 sm:flex-1 md:gap-4 max-md:[&_.brand-name]:hidden">
        <BrandLink compact />
        <span aria-hidden="true" className="h-6 w-px shrink-0 bg-border" />
        <div className="min-w-0 flex-1">
          <StudioProjectMenu editor={editor} save={save} openDialog={openDialog} onHistory={() => setHistory(true)} />
          <StudioSaveStatus key={editor.draftKey} editor={editor} save={save} />
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
        {annotations && (
          <AnnotateButton active={annotations.active} disabled={!editor.ready}
            onClick={annotations.active ? annotations.finish : annotations.start} />
        )}
        <Button
          type="button" variant="outline" aria-label="Scénario et dialogues" title="Scénario et dialogues"
          disabled={!editor.ready} onClick={() => openDialog("script")}
          className="h-9 cursor-pointer gap-1.5 rounded-md px-2 text-xs font-semibold max-sm:grow sm:px-3 pointer-coarse:h-11"
        >
          <ScrollText className="size-4" aria-hidden="true" /> <span className="max-[450px]:hidden">Scénario</span>
        </Button>
        <Button
          type="button" variant="outline" aria-label="Aperçu"
          className="h-9 cursor-pointer gap-1.5 rounded-md px-2 text-xs font-semibold max-sm:grow sm:px-3 pointer-coarse:h-11"
          onClick={() => openDialog("preview")}
        >
          <Eye className="size-4" aria-hidden="true" /> <span className="max-[405px]:hidden">Aperçu</span>
        </Button>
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
