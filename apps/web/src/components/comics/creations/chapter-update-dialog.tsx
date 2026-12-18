import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import { Globe2, Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogDescription } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { comicActionMessage, publishSavedComic, type SavedProject } from "@/lib/comic/cloud";
import { comicPages } from "@/lib/comic/format";
import { unpublished } from "@/lib/comic/versions";
import { ComicDialogContent } from "../comic-dialog";
import { ChapterDialogActions, ChapterDialogLayout, chapterDialogSubmit, chapterDialogWidth } from "./chapter-dialog-layout";
import { readButton } from "./creation-ui";
import { SynopsisField } from "./synopsis-field";

export function ChapterUpdateDialog({ project: initial, onClose }: { project: SavedProject; onClose: () => void }) {
  const [project] = useState(initial);
  const setPublished = useMutation(api.comicProjects.setPublished);
  const [notify, setNotify] = useState(false);
  const [description, setDescription] = useState(project.draftDescription ?? project.live?.description ?? "");
  const [progress, setProgress] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const version = project.publicationVersion ?? 1;
  const offline = project.publicationIsPrivate;
  const changed = unpublished(project);
  const action = offline ? "Publier et remettre en ligne" : "Publier les modifications";

  async function confirm(update: boolean) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      if (update) {
        setProgress(0);
        await publishSavedComic(project, { description, notify }, setProgress);
        toast.success(`Version ${version + 1} publiée.`);
      } else {
        await setPublished({ projectId: project._id, published: true, version });
        toast.success(`Version ${version} remise en ligne.`);
      }
      onClose();
    } catch (failure) {
      setError(comicActionMessage(failure, "Impossible de publier le chapitre. Réessayez."));
    } finally {
      setBusy(false);
      setProgress(undefined);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <ComicDialogContent title={changed ? "Mettre à jour le chapitre" : offline ? "Remettre en ligne" : "Chapitre à jour"}
        className={chapterDialogWidth} busy={busy}>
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
          {changed && <SynopsisField value={description} onChange={setDescription} disabled={busy} />}
          <DialogDescription className="text-sm leading-5">
            {changed ? `La v${version + 1} remplacera la v${version} avec le brouillon enregistré. Le lien, les commentaires et les statistiques seront conservés.`
              : offline ? "La dernière version publiée retrouvera sa place dans la série." : "Votre brouillon correspond à la version en ligne."}
          </DialogDescription>
          {changed && <label className="flex items-center gap-2 text-sm">
            <Checkbox disabled={busy} checked={notify} onCheckedChange={value => setNotify(!!value)} />
            Prévenir les abonnés de la mise à jour
          </label>}
          {progress !== undefined && <p role="status" className="text-sm">Préparation et envoi · {progress}/{project.pageCount}</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {offline && changed && <Button variant="outline" className="h-auto rounded-md py-2 whitespace-normal" disabled={busy}
            onClick={() => void confirm(false)}>Remettre la v{version} en ligne sans les modifications</Button>}
          {(changed || offline) && <ChapterDialogActions busy={busy}>
            <Button className={chapterDialogSubmit} disabled={busy} onClick={() => void confirm(changed)}>
              {changed ? <Send /> : <Globe2 />}{busy ? "Publication…" : changed ? action : `Remettre la v${version} en ligne`}
            </Button>
          </ChapterDialogActions>}
        </ChapterDialogLayout>
      </ComicDialogContent>
    </Dialog>
  );
}
