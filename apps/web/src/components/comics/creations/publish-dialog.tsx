import { Link, useNavigate } from "@tanstack/react-router";
import { Files, Globe2, LoaderCircle, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { ComicRequestError, publishSavedComic, type SavedProject } from "@/lib/comic/cloud";
import { comicPages } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ComicDialogContent } from "../comic-dialog";
import { ComicLoading } from "../comic-layout";
import { creationButton, publishButton, readButton } from "./creation-ui";
import { ProjectCover } from "./project-cover";
import { PublicationFormat } from "./publication-format";
import { SeriesForm, type NewSeries } from "./series-form";
import { SynopsisField } from "./synopsis-field";

export function PublishDialog({ project, onClose }: { project: SavedProject | null | undefined; onClose: () => void }) {
  const navigate = useNavigate();
  const [chapter, setChapter] = useState(false);
  const [series, setSeries] = useState<NewSeries>();
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [preparing, setPreparing] = useState<number>();
  const [error, setError] = useState<string>();
  const busy = preparing !== undefined;
  const publicationId = project?.publicationId;
  const canPublish = !busy && (!chapter || !!series);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!project || publicationId || !canPublish) return;
    setPreparing(0);
    setError(undefined);
    try {
      const options = { description, seriesId: chapter ? series?._id : undefined };
      const { publicationId } = await publishSavedComic(project, options, setPreparing);
      toast.success(chapter ? "Chapitre publié." : "BD publiée.");
      await navigate({ to: "/publications/$publicationId", params: { publicationId } });
    } catch (failure) {
      setError(failure instanceof ComicRequestError ? failure.message : "La publication a échoué. Vérifiez que toutes les images du projet s’affichent, puis réessayez.");
    } finally {
      setPreparing(undefined);
    }
  }

  if (creating) return (
    <SeriesForm
      onCancel={() => setCreating(false)}
      onCreated={(created) => {
        setSeries(created);
        setCreating(false);
      }}
    />
  );

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <ComicDialogContent
        title={publicationId ? "Publication en ligne" : "Publier la BD"}
        className={cn(project && !publicationId && "sm:max-w-[min(46rem,calc(100%-2rem))]")} busy={busy}
      >
        {project === undefined ? <ComicLoading label="Chargement du projet…" /> : !project ? (
          <p role="alert" className="p-6 text-sm text-destructive">Ce projet est introuvable.</p>
        ) : publicationId ? (
          <div className="space-y-5 p-6">
            <DialogDescription className="text-sm wrap-anywhere">{project.title} · {comicPages(project.pageCount)}</DialogDescription>
            <Link to="/publications/$publicationId" params={{ publicationId }} className={cn(buttonVariants(), readButton)}>Lire la publication</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="grid min-w-0 sm:grid-cols-[36%_minmax(0,1fr)]">
            <div className="flex items-center border-b-2 border-(--site-ink) bg-muted/50 sm:flex-col sm:justify-center sm:border-r-2 sm:border-b-0">
              <ProjectCover project={project} disabled={busy} className="h-26 w-24 shrink-0 p-2.5 sm:h-72 sm:w-full sm:flex-1 sm:p-6 sm:[&>img]:max-h-62" />
              <div className="min-w-0 p-4 sm:w-full sm:border-t sm:py-5 sm:text-center">
                <h3 title={project.title} className="line-clamp-3 text-base leading-tight font-extrabold tracking-tight wrap-anywhere sm:text-xl">{project.title}</h3>
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
                  <Files className="size-4" aria-hidden="true" /> {comicPages(project.pageCount)}
                </p>
              </div>
            </div>
            <div className="min-w-0 space-y-4 p-4 sm:space-y-5 sm:p-6">
              <PublicationFormat
                chapter={chapter} onChange={setChapter} series={series} onSelect={setSeries}
                onCreate={() => setCreating(true)} disabled={busy}
              />
              <SynopsisField value={description} onChange={setDescription} disabled={busy} />
              <DialogDescription className="flex gap-2 text-[13px] leading-5">
                <Globe2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                La version enregistrée de vos planches sera visible dans le catalogue public.
              </DialogDescription>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              {busy && (
                <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                  <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin" />
                  {preparing < project.pageCount ? `Préparation des planches (${preparing}/${project.pageCount})…` : "Envoi de la publication…"}
                </p>
              )}
              <DialogFooter className="gap-3 min-[375px]:flex-row min-[375px]:justify-end">
                <Button type="button" variant="outline" className={creationButton} disabled={busy} onClick={onClose}>Annuler</Button>
                <Button type="submit" className={publishButton} disabled={!canPublish}>
                  <Send className="size-4" aria-hidden="true" /> {chapter ? "Publier le chapitre" : "Publier la BD"}
                </Button>
              </DialogFooter>
            </div>
          </form>
        )}
      </ComicDialogContent>
    </Dialog>
  );
}
