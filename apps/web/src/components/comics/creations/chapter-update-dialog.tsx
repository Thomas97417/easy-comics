import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import { Globe2, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogDescription } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { comicActionMessage, type SavedProject } from "@/lib/comic/cloud";
import { comicPages } from "@/lib/comic/format";
import { unpublished } from "@/lib/comic/versions";
import { ComicDialogContent } from "../comic-dialog";
import { PublicationNotice } from "../publication/publication-progress";
import { useChapterPublication } from "../publication/publication-session";
import { ChapterDialogActions, ChapterDialogLayout, ChapterPublishButton, chapterDialogClass, chapterDialogSubmit } from "./chapter-dialog-layout";
import { readButton } from "./creation-ui";
import { SynopsisField } from "./synopsis-field";
import { TitleField } from "./title-field";

export function ChapterUpdateDialog({ project, onClose }: { project: SavedProject; onClose: () => void }) {
  const { job, jobs, busy: publishing, failure, submit } = useChapterPublication(project, onClose);
  const setPublished = useMutation(api.comicProjects.setPublished);
  const [notify, setNotify] = useState(job?.options.notify ?? false);
  const [chapterTitle, setChapterTitle] = useState(job?.options.chapterTitle ?? project.live?.title ?? project.title);
  const [description, setDescription] = useState(job?.options.description ?? project.draftDescription ?? project.live?.description ?? "");
  const [restoring, setRestoring] = useState(false);
  const busy = publishing || restoring;
  const [error, setError] = useState<string>();
  const version = project.publicationVersion ?? 1;
  const offline = project.publicationIsPrivate;
  const changed = unpublished(project);
  const action = offline ? "Publier et remettre en ligne" : "Publier les modifications";

  async function confirm(update: boolean) {
    if (busy || (update && !chapterTitle.trim())) return;
    if (update) {
      setError(submit({ chapterTitle: chapterTitle.trim(), description, notify }));
      return;
    }
    setError(undefined);
    setRestoring(true);
    try {
      await setPublished({ projectId: project._id, published: true, version });
      toast.success(`Version ${version} remise en ligne.`);
      onClose();
    } catch (failure) {
      setError(comicActionMessage(failure, "Impossible de publier le chapitre. Réessayez."));
    } finally {
      setRestoring(false);
    }
  }

  const restoreButton = (
    <Button variant={changed ? "outline" : "default"} className={changed ? "h-auto rounded-md py-2 whitespace-normal" : chapterDialogSubmit}
      disabled={busy} aria-busy={restoring} onClick={() => void confirm(false)}>
      {restoring ? <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> : <Globe2 aria-hidden="true" className="size-4" />}
      Remettre la v{version} en ligne{changed && " sans les modifications"}
    </Button>
  );

  return (
    <Dialog open onOpenChange={open => { if (!open && !restoring) onClose(); }}>
      <ComicDialogContent title={changed ? "Mettre à jour le chapitre" : offline ? "Remettre en ligne" : "Chapitre à jour"}
        className={chapterDialogClass} busy={busy}>
        <ChapterDialogLayout project={project} busy={busy}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground">{offline ? "Hors ligne" : "En ligne"} · v{version}
                {project.live && !project.webtoon && ` · ${comicPages(project.live.pageCount)}`}</p>
              <p className="font-bold wrap-anywhere">{project.live?.title}</p>
            </div>
            {!offline && project.publicationId && <Link to="/publications/$publicationId" params={{ publicationId: project.publicationId }}
              target="_blank" rel="noopener" className={readButton}>Lire en ligne</Link>}
          </div>
          {changed && <TitleField label="Titre du chapitre" value={chapterTitle} onChange={setChapterTitle} disabled={busy} />}
          {changed && <SynopsisField value={description} onChange={setDescription} disabled={busy} />}
          <PublicationNotice job={job} jobs={jobs}>
            <DialogDescription className="text-sm leading-5">
              {changed ? `La v${version + 1} remplacera la v${version} avec le brouillon enregistré. Le lien, les commentaires et les statistiques seront conservés.`
                : offline ? "La dernière version publiée retrouvera sa place dans la série." : "Votre brouillon correspond à la version en ligne."}
            </DialogDescription>
          </PublicationNotice>
          {changed && <label className="flex items-center gap-2 text-sm">
            <Checkbox disabled={busy} checked={notify} onCheckedChange={value => setNotify(!!value)} />
            Prévenir les abonnés de la mise à jour
          </label>}
          {(error || failure) && <p role="alert" className="text-sm text-destructive">{error || failure}</p>}
          {offline && changed && restoreButton}
          {(changed || offline) && <ChapterDialogActions busy={busy} minimize={publishing}>
            {changed ? <ChapterPublishButton busy={publishing} disabled={restoring || !chapterTitle.trim()}
              label={action} onClick={() => void confirm(true)} /> : restoreButton}
          </ChapterDialogActions>}
        </ChapterDialogLayout>
      </ComicDialogContent>
    </Dialog>
  );
}
