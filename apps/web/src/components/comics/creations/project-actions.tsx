import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { Ellipsis, History, LockKeyhole, PencilLine, Send } from "lucide-react";
import { useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogDescription } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/cloud";
import { publicationAction, unpublished } from "@/lib/comic/versions";
import { cn } from "@/lib/utils";
import { ComicDialogContent } from "../comic-dialog";
import { ChapterDialogActions, chapterDialogSubmit } from "./chapter-dialog-layout";
import type { ListedProject } from "./project-row-details";
import { VersionHistory } from "./version-history";

function MakePrivate({ project: initial, onClose }: { project: ListedProject; onClose: () => void }) {
  const [project] = useState(initial);
  const setPublished = useMutation(api.comicProjects.setPublished);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);

  async function makePrivate() {
    setPending(true);
    try {
      await setPublished({ projectId: project._id, published: false, version: project.publicationVersion });
      onClose();
      toast.success("Chapitre hors ligne.");
    } catch (error) {
      toast.error(comicActionMessage(error, "Impossible de retirer le chapitre. Réessayez."));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
      <ComicDialogContent title="Retirer ce chapitre ?" busy={pending} initialFocus={cancelRef}>
        <div className="space-y-5 p-5">
          <DialogDescription className="text-sm leading-6 wrap-anywhere">
            « {project.publication?.title} » (v{project.publicationVersion}) sera retiré du catalogue et son lien de lecture sera désactivé.
            Le brouillon et les versions seront conservés.
          </DialogDescription>
          <ChapterDialogActions busy={pending} cancelRef={cancelRef}>
            <Button className={chapterDialogSubmit} disabled={pending} onClick={() => void makePrivate()}>
              <LockKeyhole /> {pending ? "Retrait…" : "Mettre hors ligne"}
            </Button>
          </ChapterDialogActions>
        </div>
      </ComicDialogContent>
    </Dialog>
  );
}

export function ProjectActions({ project, list }: { project: ListedProject; list: boolean }) {
  const [dialog, setDialog] = useState<"history" | "private">();
  const published = project.publicationId && !project.publicationIsPrivate;
  const action = publicationAction(project);
  const close = () => setDialog(undefined);
  return (
    <div className={cn("relative z-20 flex flex-wrap items-center gap-2", list ? "justify-end" : "mt-auto justify-center pt-2")}>
      {list && <Button variant="ghost" className="mr-auto rounded-md" onClick={() => setDialog("history")}>
        <History /> Historique
      </Button>}
      <Link to="/atelier" search={{ projet: project._id }} aria-label={`Modifier « ${project.title} »`}
        className={cn(buttonVariants({ variant: "outline" }), "rounded-md font-semibold")}>
        <PencilLine /> Modifier
      </Link>
      {(!published || unpublished(project)) && (
        <Link to="/mes-creations" search={{ publier: project._id }}
          className={cn(buttonVariants({ variant: unpublished(project) ? "brand" : "outline" }),
            "h-auto min-h-8 max-w-full rounded-md py-1.5 font-semibold whitespace-normal", !list && "order-last w-full")}>
          <Send /> {action}
        </Link>
      )}
      {(!list || published) && <DropdownMenu>
        <DropdownMenuTrigger aria-label={`Options de « ${project.title} »`} render={<Button variant="outline" size="icon" className="rounded-md" />}>
          <Ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52 rounded-lg p-1">
          <DropdownMenuItem onClick={() => setDialog("history")}><History /> Historique des versions</DropdownMenuItem>
          {published && <DropdownMenuItem onClick={() => setDialog("private")}><LockKeyhole /> Mettre hors ligne</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>}
      {dialog === "private" && <MakePrivate project={project} onClose={close} />}
      {dialog === "history" && <VersionHistory project={project} onClose={close} />}
    </div>
  );
}
