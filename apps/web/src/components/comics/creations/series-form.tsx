import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { maxComicTitleLength } from "@my-better-t-app/backend/comic-file";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Plus } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { comicActionMessage } from "@/lib/comic/cloud";
import { creationButton, creationDialog, CreationTitle, publishButton } from "./creation-ui";
import { SynopsisField } from "./synopsis-field";

export type NewSeries = FunctionReturnType<typeof api.comicSeries.create>;

export function SeriesForm({ onCreated, onCancel }: { onCreated: (series: NewSeries) => void; onCancel: () => void }) {
  const fieldId = useId();
  const createSeries = useMutation(api.comicSeries.create);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      onCreated(await createSeries({ title, description }));
    } catch (failure) {
      setError(comicActionMessage(failure, "Impossible de créer cette série. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onCancel(); }}>
      <DialogContent className={creationDialog} showCloseButton={!busy}>
        <CreationTitle>Créer une série</CreationTitle>
        <form onSubmit={submit} className="space-y-5 p-5 sm:p-6">
          <DialogDescription className="text-sm">Votre série apparaîtra dans le catalogue dès la publication du premier chapitre.</DialogDescription>
          <div className="space-y-2">
            <Label htmlFor={fieldId} className="text-sm font-bold">Titre de la série</Label>
            <Input
              id={fieldId} className="h-11 rounded-[10px] bg-background text-base md:text-sm dark:bg-background"
              required maxLength={maxComicTitleLength} value={title} onChange={(event) => setTitle(event.target.value)} disabled={busy}
            />
          </div>
          <SynopsisField value={description} onChange={setDescription} disabled={busy} />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-3">
            <Button type="button" className={creationButton} variant="outline" disabled={busy} onClick={onCancel}>Annuler</Button>
            <Button type="submit" className={publishButton} disabled={!title.trim() || busy}>
              <Plus className="size-4" aria-hidden="true" /> {busy ? "Création…" : "Créer la série"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
