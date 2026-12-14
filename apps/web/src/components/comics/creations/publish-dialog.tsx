import { Link, useNavigate } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { Files, Globe2, LoaderCircle, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { ComicRequestError, comicActionMessage, publishSavedComic, type SavedProject } from "@/lib/comic/cloud";
import { comicPages } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ComicDialogContent } from "../comic-dialog";
import { ComicLoading } from "../comic-layout";
import { ChapterSeriesPicker } from "./chapter-series-picker";
import { creationButton, publishButton, readButton } from "./creation-ui";
import { ProjectCover } from "./project-cover";
import type { NewSeries } from "./series-form";
import { SynopsisField } from "./synopsis-field";

export function PublishDialog({ project, onClose }: { project: SavedProject | null | undefined; onClose: () => void }) {
  const navigate = useNavigate();
  const setPublished = useMutation(api.comicProjects.setPublished);
  const [series, setSeries] = useState<NewSeries>();
  const [enteredSeriesTitle, setSeriesTitle] = useState<string>();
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
      const options = series ? { description, seriesId: series._id } : { description, seriesTitle };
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
        className={cn(project && !publicationId && "sm:max-w-[min(46rem,calc(100%-2rem))]")} busy={busy}
      >
        {project === undefined ? <ComicLoading label="Chargement du projet…" /> : !project ? (
          <p role="alert" className="p-6 text-sm text-destructive">Ce projet est introuvable.</p>
        ) : isPrivate ? (
          <div className="space-y-5 p-6">
            <DialogDescription className="text-sm wrap-anywhere">
              La version déjà publiée de « {project.title} » redeviendra publique et retrouvera sa place dans la série.
            </DialogDescription>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter className="gap-3 min-[375px]:flex-row min-[375px]:justify-end">
              <Button type="button" variant="outline" className={creationButton} disabled={busy} onClick={onClose}>Annuler</Button>
              <Button type="button" className={publishButton} disabled={busy} onClick={() => void restorePublication()}>
                <Globe2 className="size-4" aria-hidden="true" /> {restoring ? "Remise en ligne…" : "Remettre en ligne"}
              </Button>
            </DialogFooter>
          </div>
        ) : publicationId ? (
          <div className="space-y-5 p-6">
            <DialogDescription className="text-sm wrap-anywhere">{project.title} · {comicPages(project.pageCount)}</DialogDescription>
            <Link to="/publications/$publicationId" params={{ publicationId }} className={readButton}>Lire le chapitre</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="grid min-w-0 sm:grid-cols-[36%_minmax(0,1fr)]">
            <div className="flex items-center border-b bg-muted/50 sm:flex-col sm:justify-center sm:border-r sm:border-b-0">
              <ProjectCover project={project} disabled={busy} className="h-26 w-24 shrink-0 p-2.5 sm:h-72 sm:w-full sm:flex-1 sm:p-6 sm:[&>img]:max-h-62" />
              <div className="min-w-0 p-4 sm:w-full sm:border-t sm:py-5 sm:text-center">
                <h3 title={project.title} className="line-clamp-3 text-base leading-tight font-extrabold tracking-tight wrap-anywhere sm:text-xl">{project.title}</h3>
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
                  <Files className="size-4" aria-hidden="true" /> {comicPages(project.pageCount)}
                </p>
              </div>
            </div>
            <div className="min-w-0 space-y-4 p-4 sm:space-y-5 sm:p-6">
              <ChapterSeriesPicker
                series={series} onSelect={setSeries} title={seriesTitle} onTitleChange={setSeriesTitle} disabled={busy}
              />
              <SynopsisField value={description} onChange={setDescription} disabled={busy} />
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
              <DialogFooter className="gap-3 min-[375px]:flex-row min-[375px]:justify-end">
                <Button type="button" variant="outline" className={creationButton} disabled={busy} onClick={onClose}>Annuler</Button>
                <Button type="submit" className={publishButton} disabled={!canPublish}>
                  <Send className="size-4" aria-hidden="true" /> Publier le chapitre
                </Button>
              </DialogFooter>
            </div>
          </form>
        )}
      </ComicDialogContent>
    </Dialog>
  );
}
