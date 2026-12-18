import { maxComicTitleLength } from "@my-better-t-app/backend/comic-file";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { comicActionMessage } from "@/lib/comic/errors";

export type RenameTarget =
  | { rename: "project" }
  | { rename: "chapter"; online: boolean; scheduled: boolean }
  | { rename: "series"; series: Pick<OwnedSeries, "_id" | "title" | "publishedChapterCount"> };

export const renameLabels = {
  project: { action: "Renommer le projet", field: "Nom du projet" },
  chapter: { action: "Renommer le chapitre", field: "Nom du chapitre" },
  series: { action: "Renommer la série", field: "Nom de la série" },
};

function description(target: RenameTarget) {
  if (target.rename === "series") {
    return target.series.publishedChapterCount > 0
      ? "Le nouveau nom sera visible immédiatement dans le catalogue. Les titres des chapitres resteront inchangés."
      : "Les titres des chapitres resteront inchangés.";
  }
  if (target.rename === "chapter") {
    if (target.scheduled) return "Le nouveau titre s’applique au brouillon. La sortie programmée gardera son titre actuel.";
    if (target.online) return "Les lecteurs verront le nouveau titre après publication des modifications.";
    return "Le nom de la série restera inchangé.";
  }
}

export function StudioRename({ target, editor, onClose }: {
  target: RenameTarget;
  editor: ComicEditor;
  onClose: () => void;
}) {
  const fieldId = useId();
  const renameSeries = useMutation(api.comicSeries.rename);
  const initial = target.rename === "series" ? target.series.title : editor.comic.title;
  const [title, setTitle] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const { action, field } = renameLabels[target.rename];
  const detail = description(target);
  const name = title.trim();
  const canSave = !saving && !!name && name !== initial;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    if (target.rename === "series") {
      setSaving(true);
      setError(undefined);
      try {
        await renameSeries({ seriesId: target.series._id, title: name });
        toast.success("Série renommée.");
      } catch (failure) {
        setError(comicActionMessage(failure, "Impossible de renommer la série. Réessayez."));
        setSaving(false);
        return;
      }
    } else {
      editor.rename(name);
    }
    onClose();
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent className="rounded-xl p-5" showCloseButton={!saving}>
        <DialogHeader className="gap-2">
          <DialogTitle className="pr-6">{action}</DialogTitle>
          {detail && <DialogDescription className="text-xs leading-relaxed">{detail}</DialogDescription>}
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} aria-busy={saving}>
          <div className="space-y-2">
            <Label htmlFor={fieldId}>{field}</Label>
            <Input
              id={fieldId} required disabled={saving} maxLength={maxComicTitleLength}
              value={title} onChange={event => setTitle(event.currentTarget.value)}
              onFocus={event => event.currentTarget.select()}
            />
          </div>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <DialogFooter>
            <DialogClose disabled={saving} render={<Button type="button" variant="outline" className="rounded-lg" />}>
              Annuler
            </DialogClose>
            <Button type="submit" className="rounded-lg" disabled={!canSave}>
              {saving ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
