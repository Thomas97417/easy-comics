import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { Globe, LockKeyhole, PencilLine } from "lucide-react";
import { useRef, useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { DialogDescription } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { comicActionMessage, type SavedProject } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";
import { ComicDialogContent } from "../comic-dialog";
import { ChapterDialogActions, ChapterDialogLayout, chapterDialogSubmit, chapterDialogWidth } from "./chapter-dialog-layout";

const actionStyle = "h-9 w-22 gap-1.5 rounded-md px-1 font-semibold transition-colors motion-reduce:transition-none";
const outlineAction = cn(buttonVariants({ variant: "outline" }), actionStyle);

function VisibilityBadge({ published = false, action }: { published?: boolean; action: string }) {
  const Icon = published ? Globe : LockKeyhole;
  return (
    <>
      <span className="inline-flex items-center gap-1.5 group-hover/button:hidden group-focus-visible/button:hidden">
        <Icon aria-hidden="true" className="size-3.5" />
        {published ? "Publié" : "Privé"}
      </span>
      <span className="hidden group-hover/button:inline group-focus-visible/button:inline">
        {action}
      </span>
    </>
  );
}

function MakeProjectPrivate({ project }: { project: SavedProject }) {
  const setPublished = useMutation(api.comicProjects.setPublished);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function makePrivate() {
    setPending(true);
    try {
      await setPublished({ projectId: project._id, published: false });
      setOpen(false);
      toast.success("Chapitre passé en privé.");
    } catch (error) {
      toast.error(comicActionMessage(error, "Impossible de rendre ce chapitre privé. Réessayez."));
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!pending) setOpen(next); }}>
      <AlertDialogTrigger
        render={<Button type="button" variant="ghost" className={cn(actionStyle, "bg-accent text-accent-foreground hover:bg-accent/70 dark:hover:bg-accent/70")} />}
        aria-label={`Publié. Rendre « ${project.title} » privé`}
      >
        <VisibilityBadge published action="Rendre privé" />
      </AlertDialogTrigger>
      <ComicDialogContent title="Rendre ce chapitre privé ?" className={chapterDialogWidth} busy={pending} initialFocus={cancelRef}>
        <ChapterDialogLayout project={project} busy={pending}>
          <div className="flex flex-1 items-center">
            <DialogDescription className="flex gap-2 text-sm leading-6">
              <LockKeyhole className="mt-1 size-4 shrink-0" aria-hidden="true" />
              <span>« {project.title} » sera retiré du catalogue et son lien de lecture sera désactivé. Vous pourrez le remettre en ligne depuis Mes créations.</span>
            </DialogDescription>
          </div>
          <ChapterDialogActions busy={pending} cancelRef={cancelRef}>
            <AlertDialogAction type="button" className={chapterDialogSubmit} disabled={pending} onClick={() => void makePrivate()}>
              <LockKeyhole className="size-4" aria-hidden="true" /> {pending ? "Changement…" : "Rendre privé"}
            </AlertDialogAction>
          </ChapterDialogActions>
        </ChapterDialogLayout>
      </ComicDialogContent>
    </AlertDialog>
  );
}

export function ProjectActions({ project, list }: { project: SavedProject; list: boolean }) {
  const { _id, title, publicationId, publicationIsPrivate } = project;
  const published = publicationId && !publicationIsPrivate;
  const publicationAction = publicationId ? "Republier" : "Publier";

  return (
    <div className={cn("@container/actions relative z-20 mt-auto flex gap-2 pt-2.5", !list && "justify-center")}>
      {published ? <MakeProjectPrivate project={project} /> : (
        <Link
          to="/mes-creations" search={{ publier: _id }}
          aria-label={`Privé. ${publicationAction} « ${title} »`}
          className={outlineAction}
        >
          <VisibilityBadge action={publicationAction} />
        </Link>
      )}
      <Link
        to="/atelier" search={{ projet: _id }} aria-label={`Modifier « ${title} »`} title="Modifier le projet"
        className={cn(outlineAction, "@max-[11.5rem]/actions:w-9")}
      >
        <PencilLine className="size-3.5" aria-hidden="true" />
        <span className="@max-[11.5rem]/actions:hidden">Modifier</span>
      </Link>
    </div>
  );
}
