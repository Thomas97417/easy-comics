import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvex } from "convex/react";
import { PublishDialog } from "@/components/comics/creations/publish-dialog";
import { VersionHistory } from "@/components/comics/creations/version-history";
import { publicationStatus } from "@/lib/comic/versions";
import { useStudioSave } from "@/hooks/use-studio-save";
import { CorrectionDialog } from "./correction-dialog";
import { ImportEpisodeDialog } from "./import-episode-dialog";
import { useContext, useState } from "react";
import {
  ChevronDown,
  Download,
  Eye,
  FileImage,
  FileText,
  LoaderCircle,
} from "lucide-react";
import { BrandLink } from "@/components/brand-link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ExportFormat } from "@/lib/comic/export";
import { ProjectTabContext } from "./projects/project-tab";
import { StudioProjectMenu } from "./projects/studio-project-menu";
import { StudioCloudSave } from "./studio-cloud-save";
import { StudioMenu } from "./studio-controls";
import { StudioSaveStatus } from "./studio-save-status";

export type StudioDialog = "adapt" | "rename" | "preview" | "shortcuts";

const formats = [
  { format: "png", name: "Image PNG", scope: "Page active · sans perte", Icon: FileImage },
  { format: "jpg", name: "Image JPEG", scope: "Page active", Icon: FileImage },
  { format: "pdf", name: "Document PDF", scope: "Toutes les pages", Icon: FileText },
] as const;

export function StudioHeader({
  editor,
  openDialog,
}: {
  editor: ComicEditor;
  openDialog: (dialog: StudioDialog) => void;
}) {
  const [exporting, setExporting] = useState(false);
  const tab = useContext(ProjectTabContext);
  const ownerId = tab?.ownerId;
  const client = useConvex();
  const save = useStudioSave(editor, ownerId);
  const cloudProject = save.cloud;
  const id = cloudProject?.projectId;
  const { project, stale } = save;
  const [history, setHistory] = useState(false);
  const [publication, setPublication] = useState<NonNullable<typeof project>>();
  const state = save.problem === "conflict" || stale ? "Version plus récente sur le compte"
    : save.problem ? "Échec de la synchronisation"
    : project ? publicationStatus(project, !editor.isCloudCurrent) : !id ? "Brouillon sur cet appareil" : undefined;
  async function publish() {
    try {
      if (project?.scheduledAt) return setPublication(project);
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
    }
  }

  async function download(format: ExportFormat, limit?: number) {
    setExporting(true);
    try {
      const { exportComic } = await import("@/lib/comic/export");
      await exportComic(editor.comic, editor.page, format, limit);
      toast.success("Export téléchargé");
    } catch {
      toast.error("L’export a échoué", "Vérifiez que les images du projet s’affichent, puis réessayez.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <header className={`group/studio-header relative z-10 flex min-w-0 items-center justify-between gap-2 border-b bg-background px-2.5 sm:gap-4 sm:px-5 ${state ? "max-lg:pb-5" : ""}`}>
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-4">
        <BrandLink compact />
        <span aria-hidden="true" className="h-6 w-px shrink-0 bg-border" />
        <div className="min-w-0 flex-1">
          <StudioProjectMenu editor={editor} projectId={id} openDialog={openDialog} onHistory={() => setHistory(true)} />
          {state && <div role="status" title={state}
            className={`truncate px-1.5 text-[11px] leading-4 font-medium max-lg:absolute max-lg:inset-x-2 max-lg:bottom-1 sm:px-2 ${save.problem || stale ? "text-destructive" : "text-primary"}`}>
            {state}
          </div>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <StudioSaveStatus
          key={editor.draftKey}
          status={cloudProject && editor.isCloudCurrent && !stale ? "cloud" : editor.saveStatus}
        />
        <Button
          type="button"
          variant="outline"
          aria-label="Aperçu"
          className="h-8 cursor-pointer gap-1.5 rounded-md px-2 text-xs font-semibold sm:h-[34px] sm:px-3"
          onClick={() => openDialog("preview")}
        >
          <Eye className="size-4" /> <span className="hidden sm:inline max-md:group-has-data-series/studio-header:hidden">Aperçu</span>
        </Button>
        <StudioCloudSave editor={editor} ownerId={ownerId} save={save}
          onHistory={() => setHistory(true)} onPublish={() => void publish()} />
        {history && project && <VersionHistory project={project} draft={editor.comic} modified={!editor.isCloudCurrent || stale} replace={save.replace} onClose={() => setHistory(false)} />}
        {publication && <PublishDialog project={publication} studio onClose={() => setPublication(undefined)} />}
        {tab?.correction && tab.correction.targetId === id && editor.ready &&
          <CorrectionDialog editor={editor} save={save} source={tab.correction.source} onClose={() => tab.setCorrection()} />}
        {editor.incoming && <ImportEpisodeDialog editor={editor} save={save} seriesId={project?.seriesId ?? editor.comic.targetSeries} />}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="outline"
                disabled={exporting}
                aria-label="Exporter"
                className="h-8 cursor-pointer gap-1 rounded-md px-2 font-semibold sm:h-[34px] sm:gap-1.5 sm:px-3"
              />
            }
          >
            {exporting ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            <span className="hidden lg:inline">Exporter</span> <ChevronDown className="hidden size-3 opacity-80 sm:block" />
          </DropdownMenuTrigger>
          <StudioMenu align="end" className="min-w-[203px]">
            {editor.comic.webtoon && (
              <>
                {[2160, 1280].map((limit) => (
                  <DropdownMenuItem key={limit} onClick={() => void download("zip", limit)}>
                    <Download className="size-4 text-primary" />
                    <span>Chapitre ZIP <span className="text-xs text-muted-foreground">· JPEG ≤ {limit} px</span></span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
              </>
            )}
            {formats.filter(({ format }) => !editor.comic.webtoon || format !== "pdf").map(({ format, name, scope, Icon }) => (
              <DropdownMenuItem
                key={format}
                onClick={() => void download(format)}
                className="gap-2.5"
              >
                <Icon className="size-4 text-primary" />
                <span>
                  <span className="block font-semibold">{name}</span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">{editor.comic.webtoon ? "Séquence active" : scope}</span>
                </span>
              </DropdownMenuItem>
            ))}
          </StudioMenu>
        </DropdownMenu>
      </div>
    </header>
  );
}
