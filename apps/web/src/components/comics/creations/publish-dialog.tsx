import { Link, useNavigate } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { useMutation } from "convex/react";
import { Globe2, LoaderCircle, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { CompactCount } from "@/components/compact-count";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { ComicRequestError, comicActionMessage, publishSavedComic, type OwnedSeries, type SavedProject } from "@/lib/comic/cloud";
import { comicPages } from "@/lib/comic/format";
import { ComicDialogContent } from "../comic-dialog";
import { ComicLoading } from "../comic-layout";
import { SeriesTagPicker } from "../series/series-tag-picker";
import { ChapterDialogActions, ChapterDialogLayout, chapterDialogSubmit, chapterDialogWidth } from "./chapter-dialog-layout";
import { ChapterSeriesPicker } from "./chapter-series-picker";
import { readButton } from "./creation-ui";
import { SynopsisField } from "./synopsis-field";

export function PublishDialog({ project, onClose }: { project: SavedProject | null | undefined; onClose: () => void }) {
  const navigate = useNavigate();
  const setPublished = useMutation(api.comicProjects.setPublished);
  const [series, setSeries] = useState<OwnedSeries>();
  const [enteredSeriesTitle, setSeriesTitle] = useState<string>();
  const [tags, setTags] = useState<SeriesTag[]>([]);
  const [description, setDescription] = useState("");
  const [preparing, setPreparing] = useState<number>();
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string>();
  const busy = restoring || preparing !== undefined;
  const publicationId = project?.publicationId;
  const isPrivate = project?.publicationIsPrivate;
  const seriesTitle = enteredSeriesTitle ?? project?.title ?? "";
  const canPublish = !busy && (!!series || !!seriesTitle.trim());

  async function restorePublication() {
    if (!project || busy) return;
    setRestoring(true);
    setError(undefined);
    try {
      await setPublished({ projectId: project._id, published: true });
      toast.success("Chapitre remis en ligne.");
      onClose();
    } catch (failure) {
      setError(comicActionMessage(failure, "Impossible de remettre ce chapitre en ligne. Réessayez."));
    } finally {
      setRestoring(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!project || publicationId || !canPublish) return;
    setPreparing(0);
    setError(undefined);
    try {
      const options = series ? { description, seriesId: series._id } : { description, seriesTitle, tags };
      const { publicationId } = await publishSavedComic(project, options, setPreparing);
      toast.success("Chapitre publié.");
      await navigate({ to: "/publications/$publicationId", params: { publicationId } });
    } catch (failure) {
      setError(failure instanceof ComicRequestError ? failure.message : "La publication a échoué. Vérifiez que toutes les images du projet s’affichent, puis réessayez.");
    } finally {
      setPreparing(undefined);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <ComicDialogContent
        title={isPrivate ? "Remettre le chapitre en ligne ?" : publicationId ? "Chapitre en ligne" : "Publier un chapitre"}
        className={project && !publicationId ? chapterDialogWidth : undefined} busy={busy}
      >
        {project === undefined ? <ComicLoading label="Chargement du projet…" /> : !project ? (
          <p role="alert" className="p-6 text-sm text-destructive">Ce projet est introuvable.</p>
        ) : isPrivate ? (
          <div className="space-y-5 p-6">
            <DialogDescription className="text-sm wrap-anywhere">
              La version déjà publiée de « {project.title} » redeviendra publique et retrouvera sa place dans la série.
            </DialogDescription>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <ChapterDialogActions busy={busy}>
              <Button type="button" className={chapterDialogSubmit} disabled={busy} onClick={() => void restorePublication()}>
                <Globe2 className="size-4" aria-hidden="true" /> {restoring ? "Remise en ligne…" : "Remettre en ligne"}
              </Button>
            </ChapterDialogActions>
          </div>
        ) : publicationId ? (
          <div className="space-y-5 p-6">
            <DialogDescription className="text-sm wrap-anywhere">{project.title} · <CompactCount count={project.pageCount} format={comicPages} /></DialogDescription>
            <Link to="/publications/$publicationId" params={{ publicationId }} className={readButton}>Lire le chapitre</Link>
          </div>
        ) : (
          <form onSubmit={submit}>
            <ChapterDialogLayout project={project} busy={busy}>
              <ChapterSeriesPicker
                series={series} onSelect={setSeries} title={seriesTitle} onTitleChange={setSeriesTitle} disabled={busy}
              />
              <SynopsisField value={description} onChange={setDescription} disabled={busy} />
              {!series && <SeriesTagPicker value={tags} onChange={setTags} disabled={busy} />}
              <DialogDescription className="flex gap-2 text-[13px] leading-5">
                <Globe2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                La version enregistrée de vos planches sera visible dans le catalogue public.
              </DialogDescription>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              {preparing !== undefined && (
                <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                  <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin" />
                  {preparing < project.pageCount ? `Préparation des planches (${preparing}/${project.pageCount})…` : "Envoi de la publication…"}
                </p>
              )}
              <ChapterDialogActions busy={busy}>
                <Button type="submit" className={chapterDialogSubmit} disabled={!canPublish}>
                  <Send className="size-4" aria-hidden="true" /> Publier le chapitre
                </Button>
              </ChapterDialogActions>
            </ChapterDialogLayout>
          </form>
        )}
      </ComicDialogContent>
    </Dialog>
  );
}
