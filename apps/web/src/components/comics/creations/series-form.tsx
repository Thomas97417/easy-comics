import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { seriesStatuses, type SeriesTag } from "@my-better-t-app/backend/series-tags";
import { maxStoryGuideLength, storyGuideName } from "@my-better-t-app/backend/agent/cards";
import { useAction, useMutation } from "convex/react";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { comicActionMessage, type OwnedSeries } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";
import { FormatPicker } from "../format-picker";
import { ComicDialogContent } from "../comic-dialog";
import { SeriesTagPicker } from "../series/series-tag-picker";
import { creationButton, creationInput, publishButton } from "./creation-ui";
import { coverBytes, SeriesCover } from "./series-cover";
import { SynopsisField } from "./synopsis-field";
import { TitleField } from "./title-field";

type Props = { series?: OwnedSeries; onSaved: () => void; onCancel: () => void };

export function SeriesForm({ series, onSaved, onCancel }: Props) {
  const createSeries = useMutation(api.comicSeries.create);
  const updateSeries = useMutation(api.comicSeries.setTags);
  const [webtoon, setWebtoon] = useState(!!series?.webtoon);
  const [status, setStatus] = useState<typeof seriesStatuses[number]>(series?.releaseInfo?.status ?? "En cours");
  const [frequency, setFrequency] = useState(series?.releaseInfo?.frequency ?? "");
  const [originalNotes] = useState(series?.notes ?? "");
  const [notes, setNotes] = useState(originalNotes);
  const [title, setTitle] = useState(series?.title ?? "");
  const [description, setDescription] = useState(series?.description ?? "");
  const [cover, setCover] = useState<File | null>();
  const saveIllustrated = useAction(api.comics.avatarWorker.saveSeriesCover);
  const [tags, setTags] = useState<SeriesTag[]>(series?.tags ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const canSave = !busy && !!title.trim();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setBusy(true);
    setError(undefined);
    try {
      const releaseInfo = { status, frequency };
      const changes = {
        tags, releaseInfo, ...(webtoon !== !!series?.webtoon && { webtoon }),
        ...(notes !== originalNotes && { notes, previousNotes: originalNotes }),
      };
      if (cover) await saveIllustrated({
        ...changes, seriesId: series?._id, title, description, image: await coverBytes(cover),
      });
      else if (series) await updateSeries({
        ...changes, seriesId: series._id, resetCover: cover === null,
        ...(description !== series.description && { description }),
        ...(title.trim() !== series.title && { title }),
      });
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
          <DialogDescription className="text-sm">
            {series && series.publishedChapterCount > 0
              ? "Les modifications du titre et des informations publiques seront visibles immédiatement."
              : "Votre série apparaîtra dans le catalogue dès la publication du premier chapitre."}
          </DialogDescription>
          {!series?.chapterCount ? <FormatPicker webtoon={webtoon} onChange={setWebtoon} /> :
            <p className="text-xs text-muted-foreground">Le format {webtoon ? "Webtoon" : "Planches"} est lié aux chapitres existants.</p>}
          <TitleField label="Titre de la série" value={title} onChange={setTitle} disabled={busy} />
          <SeriesCover series={series} value={cover} onChange={setCover} disabled={busy} />
          <SynopsisField value={description} onChange={setDescription} disabled={busy} />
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
            <summary className="cursor-pointer text-sm font-bold">{storyGuideName}</summary>
            <p className="text-xs text-muted-foreground">
              Cette fiche reste privée. L’agent IA la reçoit par défaut dans tous les chapitres.
              Vous pouvez la désactiver dans les références de chaque conversation.
            </p>
            <Textarea value={notes} onChange={(event) => setNotes(event.target.value)}
              maxLength={Math.max(maxStoryGuideLength, originalNotes.length)}
              aria-label={storyGuideName} disabled={busy} className={cn(creationInput, "min-h-36")}
              placeholder="Fil conducteur, règles du monde, évolutions prévues à long terme…" />
            {originalNotes && !notes.trim() && (
              <p className="text-xs text-destructive">Enregistrer supprimera cette fiche pour toute la série.</p>
            )}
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
