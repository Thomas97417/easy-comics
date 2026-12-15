import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { maxComicTitleLength } from "@my-better-t-app/backend/comic-file";
import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { useMutation } from "convex/react";
import { Plus } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { comicActionMessage, type OwnedSeries } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";
import { ComicDialogContent } from "../comic-dialog";
import { SeriesTagPicker } from "../series/series-tag-picker";
import { creationButton, creationInput, publishButton } from "./creation-ui";
import { SynopsisField } from "./synopsis-field";

type Props = { series?: OwnedSeries; onSaved: () => void; onCancel: () => void };

export function SeriesForm({ series, onSaved, onCancel }: Props) {
  const fieldId = useId();
  const createSeries = useMutation(api.comicSeries.create);
  const updateTags = useMutation(api.comicSeries.setTags);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState<SeriesTag[]>(series?.tags ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const canSave = !busy && (!!series || !!title.trim());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setBusy(true);
    setError(undefined);
    try {
      if (series) await updateTags({ seriesId: series._id, tags });
      else await createSeries({ title, description, tags });
      onSaved();
    } catch (failure) {
      setError(comicActionMessage(failure, "Impossible d’enregistrer cette série. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onCancel(); }}>
      <ComicDialogContent title={series ? "Modifier les tags" : "Créer une série"} busy={busy}>
        <form onSubmit={submit} className="space-y-5 p-5 sm:p-6">
          {series ? (
            <DialogDescription className="text-base font-semibold wrap-anywhere text-foreground">{series.title}</DialogDescription>
          ) : (
            <>
              <DialogDescription className="text-sm">Votre série apparaîtra dans le catalogue dès la publication du premier chapitre.</DialogDescription>
              <div className="space-y-2">
                <Label htmlFor={fieldId} className="text-sm font-bold">Titre de la série</Label>
                <Input
                  id={fieldId} className={cn(creationInput, "h-11")}
                  required maxLength={maxComicTitleLength} value={title} onChange={(event) => setTitle(event.target.value)} disabled={busy}
                />
              </div>
              <SynopsisField value={description} onChange={setDescription} disabled={busy} />
            </>
          )}
          <SeriesTagPicker value={tags} onChange={setTags} disabled={busy} />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-3">
            <Button type="button" className={creationButton} variant="outline" disabled={busy} onClick={onCancel}>Annuler</Button>
            <Button type="submit" className={publishButton} disabled={!canSave}>
              {!series && <Plus className="size-4" aria-hidden="true" />}
              {busy ? "Enregistrement…" : series ? "Enregistrer" : "Créer la série"}
            </Button>
          </DialogFooter>
        </form>
      </ComicDialogContent>
    </Dialog>
  );
}
