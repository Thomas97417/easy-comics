import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { maxComicTitleLength } from "@my-better-t-app/backend/comic-file";
import { maxSeriesNotes, seriesStatuses, type SeriesTag } from "@my-better-t-app/backend/series-tags";
import { useMutation } from "convex/react";
import { Plus } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { comicActionMessage, type OwnedSeries } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";
import { FormatPicker } from "../format-picker";
import { ComicDialogContent } from "../comic-dialog";
import { SeriesTagPicker } from "../series/series-tag-picker";
import { creationButton, creationInput, publishButton } from "./creation-ui";
import { SynopsisField } from "./synopsis-field";

type Props = { series?: OwnedSeries; onSaved: () => void; onCancel: () => void };

export function SeriesForm({ series, onSaved, onCancel }: Props) {
  const fieldId = useId();
  const createSeries = useMutation(api.comicSeries.create);
  const updateTags = useMutation(api.comicSeries.setTags);
  const [webtoon, setWebtoon] = useState(false);
  const [status, setStatus] = useState<typeof seriesStatuses[number]>(series?.releaseInfo?.status ?? "En cours");
  const [frequency, setFrequency] = useState(series?.releaseInfo?.frequency ?? "");
  const [notes, setNotes] = useState(series?.notes ?? "");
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
      const releaseInfo = { status, frequency };
      if (series) await updateTags({ seriesId: series._id, tags, releaseInfo, notes });
      else await createSeries({ title, description, tags, releaseInfo, notes, webtoon: webtoon || undefined });
      onSaved();
    } catch (failure) {
      setError(comicActionMessage(failure, "Impossible d’enregistrer cette série. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onCancel(); }}>
      <ComicDialogContent title={series ? "Modifier la série" : "Créer une série"} busy={busy}>
        <form onSubmit={submit} className="space-y-5 p-5 sm:p-6">
          {series ? (
            <DialogDescription className="text-base font-semibold wrap-anywhere text-foreground">{series.title}</DialogDescription>
          ) : (
            <>
              <DialogDescription className="text-sm">Votre série apparaîtra dans le catalogue dès la publication {webtoon ? "du premier épisode" : "du premier chapitre"}.</DialogDescription>
              <FormatPicker webtoon={webtoon} onChange={setWebtoon} />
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
          <fieldset className="space-y-2" disabled={busy}>
            <legend className="text-sm font-bold">Statut de la série</legend>
            <div className="flex flex-wrap gap-2">
              {seriesStatuses.map((option) => (
                <Button key={option} type="button" size="sm" aria-pressed={status === option}
                  variant={status === option ? "default" : "outline"} onClick={() => setStatus(option)}>
                  {option}
                </Button>
              ))}
            </div>
            {status === "En cours" && (
              <Input value={frequency} onChange={(event) => setFrequency(event.target.value)} maxLength={60}
                aria-label="Rythme de parution" placeholder="Rythme de parution (ex. chaque vendredi)" />
            )}
          </fieldset>
          <SeriesTagPicker value={tags} onChange={setTags} disabled={busy} />
          <details className="space-y-2">
            <summary className="cursor-pointer text-sm font-bold">Fiche privée de la série</summary>
            <p className="text-xs text-muted-foreground">
              Ces notes restent privées. Vous pourrez choisir de les joindre à un message de l’agent dans chaque nouveau projet de cette série.
            </p>
            <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={maxSeriesNotes}
              aria-label="Fiche privée de la série" disabled={busy} className={cn(creationInput, "min-h-28")}
              placeholder="Personnages, lieux récurrents, style graphique, chronologie…" />
          </details>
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
