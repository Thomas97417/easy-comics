import { useState } from "react";
import { ComicDialogContent } from "@/components/comics/comic-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import { loadComicDraft, type SavedProject } from "@/lib/comic/cloud";

export function CorrectionDialog({ editor, save, source, onClose }: {
  editor: ComicEditor; save: StudioSave; source: SavedProject; onClose: () => void;
}) {
  const { project } = save;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!project?.publicationId) return null;
  const disabled = busy || editor.savingToCloud || !editor.canReplace || save.stale;

  async function apply() {
    if (!project || disabled) return;
    setBusy(true);
    try {
      const comic = await loadComicDraft(source);
      await save.replace({ ...comic, targetSeries: project.seriesId });
      toast.success("Brouillon remplacé. Vérifiez le chapitre avant de publier les modifications.");
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Impossible de remplacer le brouillon.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <ComicDialogContent title={`Corriger le chapitre ${project.chapter}`} busy={busy}>
        <div className="grid gap-4 p-5 text-sm">
          <DialogDescription className="wrap-anywhere">
            Le titre et les planches de « {source.title} » remplaceront le brouillon « {editor.comic.title} ».
            Le contenu précédent restera dans l’historique et le projet source sera conservé.
          </DialogDescription>
          <p>La version {project.publicationVersion} restera {project.publicationIsPrivate ? "hors ligne" : "en ligne"} jusqu’à votre prochaine publication.</p>
          {save.stale && <p role="alert">Le brouillon a changé sur le compte. Actualisez le projet avant de reprendre la correction.</p>}
          {!editor.canReplace && <p role="alert">Terminez la proposition IA avant de remplacer le brouillon.</p>}
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <Button disabled={disabled} onClick={() => void apply()}>{busy ? "Remplacement…" : "Remplacer le brouillon"}</Button>
          <Button disabled={busy} variant="outline" onClick={onClose}>Annuler</Button>
        </div>
      </ComicDialogContent>
    </Dialog>
  );
}
