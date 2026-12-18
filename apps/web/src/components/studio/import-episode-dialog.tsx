import { maxComicPages } from "@my-better-t-app/backend/comic-file";
import { Files, ListPlus, Replace } from "lucide-react";
import { useContext, useState } from "react";
import { ComicDialogContent } from "@/components/comics/comic-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import { draftStorageKey, writeDraft } from "@/lib/comic/storage";
import { ProjectTabContext } from "./projects/project-tab";

export function ImportEpisodeDialog({ editor, save, seriesId }: {
  editor: ComicEditor; save: StudioSave; seriesId?: string;
}) {
  const tab = useContext(ProjectTabContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { incoming, comic } = editor;
  if (!incoming) return null;
  const total = comic.pages.length + incoming.length;
  const disabled = busy || editor.savingToCloud;

  async function apply(separate: boolean) {
    if (!incoming || disabled) return;
    setBusy(true);
    try {
      if (separate) {
        const draftKey = crypto.randomUUID();
        await writeDraft(draftStorageKey(draftKey), { draftKey, comic: {
          title: incoming[0].name.slice(0, 120), webtoon: true, pages: incoming, targetSeries: seriesId,
        } });
        tab?.openProject({ brouillon: draftKey, serie: seriesId, webtoon: true });
      } else {
        await save.replace({ ...comic, pages: incoming, coverPageId: undefined });
        toast.success("Brouillon remplacé. La publication reste inchangée.");
      }
      editor.dismissImport();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Impossible de sauvegarder le brouillon.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) editor.dismissImport(); }}>
      <ComicDialogContent title="Importer un chapitre" busy={busy}
        description={`${incoming.length} séquence(s) à importer dans « ${comic.title} ».`}>
        <div className="grid gap-3 p-5 text-sm">
          <Button className="h-10 rounded-md" variant="outline" disabled={disabled || !editor.canReplace} onClick={() => void apply(false)}>
            <Replace /> Remplacer le contenu du brouillon
          </Button>
          <p className="text-xs text-muted-foreground">{!editor.canReplace ? "Terminez la proposition IA avant de remplacer les séquences."
            : save.cloud ? "Le contenu actuel restera dans l’historique. La version publiée ne changera pas."
              : "Une copie de sécurité sera conservée dans les brouillons de cet appareil."}</p>
          <Button className="h-10 rounded-md" variant="outline" disabled={disabled || total > maxComicPages} onClick={editor.appendImport}>
            <ListPlus /> Ajouter à la suite · {total} séquences
          </Button>
          {total > maxComicPages && <p className="text-xs text-muted-foreground">Limite de {maxComicPages} séquences dépassée.</p>}
          <Button className="h-10 rounded-md" variant="outline" disabled={disabled} onClick={() => void apply(true)}>
            <Files /> Créer un nouveau chapitre
          </Button>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <DialogClose render={<Button disabled={busy} variant="ghost" className="rounded-md" />}>Annuler</DialogClose>
        </div>
      </ComicDialogContent>
    </Dialog>
  );
}
