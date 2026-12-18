import { maxComicTitleLength } from "@my-better-t-app/backend/comic-file";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { comicActionMessage, loadComicDraft, saveComicDraft, type SavedProject } from "@/lib/comic/cloud";
import { hasLocalChanges } from "@/lib/comic/storage";
import { ComicDialogContent } from "../comic-dialog";
import { ChapterDialogActions, chapterDialogSubmit } from "./chapter-dialog-layout";
import { creationInput } from "./creation-ui";

export function RenameProject({ project: initial, onClose }: { project: SavedProject; onClose: () => void }) {
  const [project] = useState(initial);
  const [title, setTitle] = useState(project.title);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const changed = title.trim() && title.trim() !== project.title;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !changed) return;
    setBusy(true);
    setError(undefined);
    try {
      if (await hasLocalChanges(project)) {
        setError("Des modifications locales sont en attente. Renommez ce projet dans l’atelier pour les conserver.");
        return;
      }
      // Le titre fait partie du fichier du brouillon. Enregistrer avec la révision affichée à l’ouverture.
      const comic = await loadComicDraft(project);
      await saveComicDraft({ ...comic, title: title.trim() }, project.draftKey, project.revision, true);
      onClose();
      toast.success("Brouillon renommé.");
    } catch (failure) {
      setError(comicActionMessage(failure, "Impossible de renommer le brouillon. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <ComicDialogContent title="Renommer le brouillon" busy={busy}
        description={project.publicationId || project.scheduledAt ? "Le titre de la publication reste inchangé." : undefined}>
        <form className="space-y-5 p-5" onSubmit={submit}>
          <label className="grid gap-2 text-sm font-bold">
            Titre du brouillon
            <Input required maxLength={maxComicTitleLength} disabled={busy} className={creationInput}
              value={title} onChange={event => setTitle(event.target.value)} />
          </label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <ChapterDialogActions busy={busy}>
            <Button type="submit" className={chapterDialogSubmit} disabled={busy || !changed}>
              {busy ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </ChapterDialogActions>
        </form>
      </ComicDialogContent>
    </Dialog>
  );
}
