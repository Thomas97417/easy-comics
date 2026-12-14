import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { Globe, LockKeyhole, PencilLine } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { comicActionMessage, type SavedProject } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";
import { creationButton } from "./creation-ui";

const actionStyle = "h-9 gap-1.5 rounded-md px-2.5 text-[10px] font-bold tracking-widest uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const darkAction = "border-white/25 bg-black/70 text-white backdrop-blur-md hover:border-white/55 hover:bg-black/85";

function MakeProjectPrivate({ project }: { project: SavedProject }) {
  const setPublished = useMutation(api.comicProjects.setPublished);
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
        render={<Button type="button" variant="secondary" className={cn(actionStyle, "border-brand bg-brand text-brand-foreground hover:border-white hover:bg-white")} />}
        aria-label={`Publié. Rendre « ${project.title} » privé`}
        title="Rendre privé"
      >
        <Globe className="size-3" aria-hidden="true" /> Publié
      </AlertDialogTrigger>
      <AlertDialogContent className="w-[calc(100%-2rem)]">
        <AlertDialogHeader>
          <AlertDialogTitle>Rendre ce chapitre privé ?</AlertDialogTitle>
          <AlertDialogDescription>
            « {project.title} » sera retiré du catalogue et son lien de lecture sera désactivé. Vous pourrez le remettre en ligne depuis Mes créations.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={creationButton} disabled={pending}>Annuler</AlertDialogCancel>
          <AlertDialogAction type="button" className={creationButton} disabled={pending} onClick={() => void makePrivate()}>
            {pending ? "Changement…" : "Rendre privé"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function ProjectActions({ project }: { project: SavedProject }) {
  const { _id, title, publicationId, publicationIsPrivate } = project;
  const published = publicationId && !publicationIsPrivate;
  const publicationAction = publicationId ? "Remettre en ligne" : "Publier";
  const darkButton = cn(buttonVariants({ variant: "secondary" }), actionStyle, darkAction);

  return (
    <div className="absolute top-3.5 left-3.5 z-30 flex gap-1.5">
      {published ? <MakeProjectPrivate project={project} /> : (
        <Link
          to="/mes-creations" search={{ publier: _id }}
          aria-label={`Privé. ${publicationAction} « ${title} »`} title={publicationAction} className={darkButton}
        >
          <LockKeyhole className="size-3" aria-hidden="true" /> Privé
        </Link>
      )}
      <Link to="/atelier" search={{ projet: _id }} aria-label={`Modifier « ${title} »`} className={darkButton}>
        <PencilLine className="size-3.5" aria-hidden="true" /> Modifier
      </Link>
    </div>
  );
}
