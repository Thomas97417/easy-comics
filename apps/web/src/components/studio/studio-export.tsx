import { Download, FileImage, FileText, Layers, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { ComicDialogContent } from "@/components/comics/comic-dialog";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ExportFormat } from "@/lib/comic/export";
import { pageSpread } from "@/lib/comic/spreads";

type ExportOption = {
  format: ExportFormat;
  name: string;
  scope: string;
  Icon: typeof FileImage;
  limit?: number;
};

export function StudioExport({ editor, onClose }: { editor: ComicEditor; onClose: () => void }) {
  const [exporting, setExporting] = useState<string>();
  const { comic, page } = editor;
  const active = comic.webtoon ? "Séquence active" : "Page active";
  const formats: ExportOption[] = [
    { format: "comic", name: "Projet modifiable (.comic)", scope: "Pages, calques et scénario", Icon: Layers },
    { format: "png", name: "Image PNG", scope: `${active} · sans perte`, Icon: FileImage },
    { format: "jpg", name: "Image JPEG", scope: active, Icon: FileImage },
  ];
  if (comic.webtoon) {
    for (const limit of [2160, 1280]) {
      formats.push({ format: "zip", name: "Chapitre ZIP", scope: `JPEG ≤ ${limit} px`, Icon: Download, limit });
    }
  } else {
    const spread = editor.spreadMode && pageSpread(comic, page.id);
    if (spread) formats.push({ format: "spread", name: "Double page PNG", scope: `${spread.width} × ${spread.height} px`, Icon: FileImage });
    formats.push({ format: "pdf", name: "Document PDF", scope: "Toutes les pages", Icon: FileText });
  }

  async function download(format: ExportFormat, limit?: number) {
    setExporting(format + (limit ?? ""));
    try {
      const { exportComic } = await import("@/lib/comic/export");
      await exportComic(comic, page, format, { limit, spreadMode: editor.spreadMode });
      toast.success("Export téléchargé");
      onClose();
    } catch (error) {
      if (format === "comic" && error instanceof Error) return toast.error("Export impossible", error.message);
      toast.error("L’export a échoué", "Vérifiez que les images du projet s’affichent, puis réessayez.");
    } finally {
      setExporting(undefined);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !exporting) onClose(); }}>
      <ComicDialogContent title="Exporter" description={comic.title} busy={!!exporting}>
        <div className="grid gap-2 p-4">
          {formats.map(({ format, name, scope, Icon, limit }) => {
            const key = format + (limit ?? "");
            return (
              <Button key={key} variant="outline" disabled={!!exporting} onClick={() => void download(format, limit)}
                className="h-auto justify-start gap-3 rounded-md p-3 text-left">
                {exporting === key ? <LoaderCircle className="animate-spin" /> : <Icon className="text-primary" />}
                <span>
                  <span className="block font-semibold">{name}</span>
                  <span className="block text-xs text-muted-foreground">{scope}</span>
                </span>
              </Button>
            );
          })}
        </div>
      </ComicDialogContent>
    </Dialog>
  );
}
