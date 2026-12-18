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
import { AnnotateButton } from "./agent/annotations/button";
import { StudioAnnotationContext } from "./agent/annotations/mode";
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
  const annotations = useContext(StudioAnnotationContext);
  const ownerId = useContext(ProjectTabContext)?.ownerId;
  const cloudProject = editor.cloud?.ownerId === ownerId ? editor.cloud : undefined;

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
    <header ref={annotations?.header} className="group/studio-header relative z-10 flex min-w-0 items-center justify-between gap-2 border-b bg-background px-2.5 sm:gap-4 sm:px-5">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-4">
        <BrandLink compact />
        <span aria-hidden="true" className="h-6 w-px shrink-0 bg-border" />
        <StudioProjectMenu editor={editor} projectId={cloudProject?.projectId} openDialog={openDialog} />
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <StudioSaveStatus
          key={editor.draftKey}
          status={cloudProject && editor.isCloudCurrent ? "cloud" : editor.saveStatus}
        />
        {annotations && (
          <AnnotateButton active={annotations.active} disabled={!editor.ready}
            onClick={annotations.active ? annotations.finish : annotations.start} />
        )}
        <Button
          type="button"
          variant="outline"
          aria-label="Aperçu"
          className="h-8 cursor-pointer gap-1.5 rounded-md px-2 text-xs font-semibold sm:h-[34px] sm:px-3"
          onClick={() => openDialog("preview")}
        >
          <Eye className="size-4" /> <span className="hidden sm:inline max-md:group-has-data-series/studio-header:hidden">Aperçu</span>
        </Button>
        <StudioCloudSave editor={editor} ownerId={ownerId} />
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="outline"
                disabled={exporting}
                aria-label="Exporter"
                className="h-8 cursor-pointer gap-1 rounded-md px-2.5 font-semibold sm:h-[34px] sm:gap-1.5 sm:px-3"
              />
            }
          >
            {exporting ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            <span className="hidden min-[390px]:inline max-md:group-has-data-series/studio-header:hidden">Exporter</span> <ChevronDown className="size-3 opacity-80" />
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
