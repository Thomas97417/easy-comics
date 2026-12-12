import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  BookOpen,
  ChevronDown,
  CircleCheck,
  Download,
  Eye,
  FileImage,
  FilePlus2,
  FileText,
  Keyboard,
  LibraryBig,
  LoaderCircle,
  PanelsTopLeft,
  Pencil,
  Send,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ExportFormat } from "@/lib/comic/export";
import { authClient } from "@/lib/auth-client";
import { StudioCloudSave } from "./studio-cloud-save";
import { StudioMenu } from "./studio-controls";

export type StudioDialog = "rename" | "new" | "sample" | "preview" | "shortcuts";

const formats = [
  { format: "png", name: "Image PNG", scope: "Page active · sans perte", Icon: FileImage },
  { format: "jpg", name: "Image JPEG", scope: "Page active", Icon: FileImage },
  { format: "pdf", name: "Document PDF", scope: "Toutes les pages", Icon: FileText },
] as const;

const statuses = {
  saving: {
    Icon: LoaderCircle,
    label: "Enregistrement…",
    detail: "Enregistrement sur cet appareil",
    className: "animate-spin",
  },
  saved: {
    Icon: CircleCheck,
    label: "Brouillon local",
    detail: "Enregistré sur cet appareil",
    className: "text-[#338469]",
  },
  cloud: {
    Icon: CircleCheck,
    label: "Enregistré dans Mes créations",
    detail: "Enregistré dans Mes créations",
    className: "text-[#338469]",
  },
  failed: {
    Icon: TriangleAlert,
    label: "Sauvegarde indisponible",
    detail: "Le navigateur n’a pas pu enregistrer ce projet",
    className: "text-destructive",
  },
};

export function StudioHeader({
  editor,
  openDialog,
}: {
  editor: ComicEditor;
  openDialog: (dialog: StudioDialog) => void;
}) {
  const [exporting, setExporting] = useState(false);
  const { data: session } = authClient.useSession();
  const ownerId = session?.user.id;
  const cloudProject = editor.cloud?.ownerId === ownerId ? editor.cloud : undefined;
  const status = statuses[cloudProject && editor.isCloudCurrent ? "cloud" : editor.saveStatus];

  async function download(format: ExportFormat) {
    setExporting(true);
    try {
      const { exportComic } = await import("@/lib/comic/export");
      await exportComic(editor.comic, editor.page, format);
      toast.success("Export téléchargé");
    } catch {
      toast.error(
        "L’export a échoué. Vérifiez que les images de la planche s’affichent, puis réessayez.",
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <header className="relative z-10 flex min-w-0 items-center justify-between gap-2 border-b bg-background px-2.5 sm:gap-4 sm:px-5">
      <div className="flex min-w-0 items-center gap-2 sm:gap-4">
        <Link
          to="/"
          aria-label="Easy Comics, accueil"
          className="flex shrink-0 items-center gap-2.5 rounded-[9px] focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          <span className="grid size-8 place-items-center rounded-[9px] bg-primary text-primary-foreground shadow-[0_2px_5px_#5b3cd448] sm:size-[34px]">
            <PanelsTopLeft className="size-[18px]" strokeWidth={2.2} />
          </span>
          <span className="hidden text-[15px] font-bold tracking-[-0.045em] min-[510px]:block">
            Easy Comics
          </span>
        </Link>
        <span aria-hidden="true" className="h-6 w-px shrink-0 bg-border" />
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Projet · ${editor.comic.title}`}
            render={
              <Button
                type="button"
                variant="ghost"
                disabled={!editor.ready}
                className="h-8 min-w-0 cursor-pointer gap-1 rounded-lg px-1.5 text-xs font-semibold sm:gap-2 sm:px-2 sm:text-[13px]"
              />
            }
          >
            <span className="truncate">{editor.comic.title}</span>{" "}
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </DropdownMenuTrigger>
          <StudioMenu>
            <DropdownMenuItem onClick={() => openDialog("rename")}>
              <Pencil /> Renommer le projet
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => openDialog("new")}>
              <FilePlus2 /> Nouveau projet
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => openDialog("sample")}>
              <BookOpen /> Ouvrir la planche d’exemple
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link to="/mes-creations" />}>
              <LibraryBig /> Mes créations
            </DropdownMenuItem>
            {cloudProject && (
              <DropdownMenuItem render={<Link to="/mes-creations" search={{ publier: cloudProject.projectId }} />}>
                <Send /> Voir les options de publication
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => openDialog("shortcuts")}>
              <Keyboard /> Raccourcis clavier
            </DropdownMenuItem>
          </StudioMenu>
        </DropdownMenu>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <span
          title={status.detail}
          role="status"
          className="mr-0.5 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground sm:mr-2"
        >
          <status.Icon className={`size-3.5 ${status.className}`} />{" "}
          <span className="sr-only md:not-sr-only">{status.label}</span>
        </span>
        <Button
          type="button"
          variant="outline"
          aria-label="Aperçu"
          className="h-8 cursor-pointer gap-1.5 rounded-lg px-2 text-xs font-semibold sm:h-[34px] sm:px-3"
          onClick={() => openDialog("preview")}
        >
          <Eye className="size-4" /> <span className="hidden sm:inline">Aperçu</span>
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
                className="h-8 cursor-pointer gap-1 rounded-lg px-2.5 font-semibold sm:h-[34px] sm:gap-1.5 sm:px-3"
              />
            }
          >
            {exporting ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            <span className="hidden min-[390px]:inline">Exporter</span> <ChevronDown className="size-3 opacity-80" />
          </DropdownMenuTrigger>
          <StudioMenu align="end" className="min-w-[203px]">
            {formats.map(({ format, name, scope, Icon }) => (
              <DropdownMenuItem
                key={format}
                onClick={() => void download(format)}
                className="gap-2.5"
              >
                <Icon className="size-4 text-primary" />
                <span>
                  <span className="block font-semibold">{name}</span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">{scope}</span>
                </span>
              </DropdownMenuItem>
            ))}
          </StudioMenu>
        </DropdownMenu>
      </div>
    </header>
  );
}
