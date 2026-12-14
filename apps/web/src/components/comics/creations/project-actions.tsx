import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { ArrowRight, Globe, LockKeyhole, PencilLine } from "lucide-react";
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

const actionStyle = "pointer-events-auto rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const darkAction = "border-white/25 bg-neutral-900 text-white hover:border-white/55 hover:bg-neutral-800";
const visibilityAction = cn(actionStyle, "group/visibility min-w-9 shrink justify-start gap-0 px-0 motion-reduce:transition-none");

function VisibilityBadge({ published = false }: { published?: boolean }) {
  const Icon = published ? Globe : LockKeyhole;
  const [current, next] = published ? ["Publié", "Privé"] : ["Privé", "Publié"];

  return (
    <span aria-hidden="true" className="flex min-w-0 items-center">
      <span className="mx-px grid w-8 shrink-0 place-items-center"><Icon className="size-4.5" /></span>
      <span className={cn(
        "grid min-w-0 grid-cols-[0fr] opacity-0",
        "group-hover/visibility:grid-cols-[1fr] group-hover/visibility:opacity-100",
        "group-focus-visible/visibility:grid-cols-[1fr] group-focus-visible/visibility:opacity-100",
        "motion-safe:transition-[grid-template-columns,opacity] motion-safe:duration-250",
      )}>
        <span className="min-w-0 overflow-hidden">
          <span className="flex w-max items-center gap-1.5 pr-2.5 text-[11px] leading-none font-semibold tracking-wide uppercase">
            <span>{current}</span>
            <ArrowRight className={cn(
              "size-3.5",
              "motion-safe:-translate-x-1 motion-safe:transition-transform motion-safe:duration-300",
              "motion-safe:group-hover/visibility:translate-x-0 motion-safe:group-focus-visible/visibility:translate-x-0",
            )} />
            <span className="font-extrabold">{next}</span>
          </span>
        </span>
      </span>
    </span>
  );
}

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
        render={<Button type="button" variant="secondary" size="lg" className={cn(visibilityAction, "border-brand bg-brand text-brand-foreground hover:bg-[#ff603c]")} />}
        aria-label={`Publié. Rendre « ${project.title} » privé`}
      >
        <VisibilityBadge published />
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
  const darkButton = cn(buttonVariants({ variant: "secondary", size: "icon-lg" }), actionStyle, darkAction);

  return (
    <div className="pointer-events-none absolute inset-x-3.5 top-3.5 z-30 flex justify-between gap-2">
      {published ? <MakeProjectPrivate project={project} /> : (
        <Link
          to="/mes-creations" search={{ publier: _id }}
          aria-label={`Privé. ${publicationAction} « ${title} »`}
          className={cn(buttonVariants({ variant: "secondary", size: "lg" }), visibilityAction, darkAction)}
        >
          <VisibilityBadge />
        </Link>
      )}
      <Link
        to="/atelier" search={{ projet: _id }} aria-label={`Modifier « ${title} »`} title="Modifier le projet" className={darkButton}
      >
        <PencilLine className="size-4.5" aria-hidden="true" />
      </Link>
    </div>
  );
}
