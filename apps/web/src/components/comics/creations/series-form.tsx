import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { maxComicTitleLength, maxSynopsisLength } from "@my-better-t-app/backend/comic-file";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { comicActionMessage } from "@/lib/comic/cloud";
import { comicButton } from "../comic-layout";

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
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor={`${fieldId}-title`}>Titre de la série</Label>
        <Input
          id={`${fieldId}-title`} className="h-10 rounded-lg text-sm" required maxLength={maxComicTitleLength}
          value={title} onChange={(event) => setTitle(event.target.value)} disabled={busy}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${fieldId}-description`}>Résumé (facultatif)</Label>
        <Textarea id={`${fieldId}-description`} rows={3} maxLength={maxSynopsisLength} value={description} onChange={(event) => setDescription(event.target.value)} disabled={busy} />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter>
        <Button type="button" className={comicButton} variant="outline" disabled={busy} onClick={onCancel}>Annuler</Button>
        <Button type="submit" className={comicButton} disabled={!title.trim() || busy}>{busy ? "Création…" : "Créer la série"}</Button>
      </DialogFooter>
    </form>
  );
}
