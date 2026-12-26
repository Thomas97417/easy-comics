import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import { BookOpen, CalendarClock, ChartNoAxesColumn, Eye, History, LockKeyhole, PencilLine, Send } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription } from "@/components/ui/dialog";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { comicActionMessage, type SavedProject } from "@/lib/comic/cloud";
import { publicationAction, unpublished } from "@/lib/comic/versions";
import { ComicLoading } from "../comic-layout";
import { PublicationStats } from "../comic-stats";
import { ComicDialogContent } from "../comic-dialog";
import { ChapterDialogActions, chapterDialogSubmit } from "./chapter-dialog-layout";
import { CreationOptions } from "./creation-ui";
import { ProjectPreviewDialog } from "./project-preview-dialog";
import { RenameProject } from "./rename-project";
import { OrganizationDialog, OrganizationItems, type Operation } from "./project-organization";
import { VersionHistory } from "./version-history";

function MakePrivate({ project: initial, onClose }: { project: SavedProject; onClose: () => void }) {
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
            « {project.live?.title ?? project.title} » (v{project.publicationVersion}) sera retiré du catalogue et son lien de lecture sera désactivé.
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

function Statistics({ project, onClose }: { project: SavedProject; onClose: () => void }) {
  const publication = useQuery(api.comicProjects.publicationStats, { projectId: project._id });
  const stats = publication?.readingStats;
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <ComicDialogContent title="Statistiques" description={project.live?.title ?? project.title}>
        {publication === undefined ? <ComicLoading /> : !publication ? (
          <p role="alert" className="p-5 text-sm">Statistiques indisponibles.</p>
        ) : (
          <div className="grid gap-4 p-5">
            <PublicationStats publication={publication} className="gap-x-5 text-base" />
            {stats && <div className="space-y-1 text-sm">
              <h3 className="font-semibold">Lectures connectées</h3>
              <p>{stats.started} au départ · {stats.halfway} à mi-parcours · {stats.finished} à la fin</p>
            </div>}
          </div>
        )}
      </ComicDialogContent>
    </Dialog>
  );
}

export function ProjectActions({ project, label }: { project: SavedProject; label: string }) {
  const [operation, setOperation] = useState<Operation>();
  const [dialog, setDialog] = useState<"history" | "private" | "stats" | "preview" | "rename">();
  const published = project.publicationId && !project.publicationIsPrivate;
  const showPublication = !!project.scheduledAt || !published || unpublished(project);
  const PublicationIcon = project.scheduledAt ? CalendarClock : Send;
  const close = () => setDialog(undefined);
  return (
    <>
      <CreationOptions title={label}>
        <DropdownMenuItem onClick={() => setDialog("preview")}><Eye /> Aperçu du brouillon</DropdownMenuItem>
        {showPublication && (
          <DropdownMenuItem
            render={<Link to="/mes-creations" search={{ publier: project._id }} resetScroll={false} />}
          >
            <PublicationIcon /> {project.scheduledAt ? "Gérer la programmation" : publicationAction(project)}
          </DropdownMenuItem>
        )}
        {published && project.publicationId && (
          <DropdownMenuItem render={<Link to="/publications/$publicationId" params={{ publicationId: project.publicationId }} />}>
            <BookOpen /> Voir en ligne
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => setDialog("history")}><History /> Historique des versions</DropdownMenuItem>
        {project.publicationId && (
          <DropdownMenuItem onClick={() => setDialog("stats")}><ChartNoAxesColumn /> Statistiques</DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => setDialog("rename")}><PencilLine /> Renommer le brouillon</DropdownMenuItem>
        {published && <DropdownMenuItem onClick={() => setDialog("private")}><LockKeyhole /> Mettre hors ligne</DropdownMenuItem>}
        <OrganizationItems project={project} onSelect={setOperation} />
      </CreationOptions>
      {operation && <OrganizationDialog operation={operation} project={project} onClose={() => setOperation(undefined)} />}
      {dialog === "preview" && <Dialog open onOpenChange={open => { if (!open) close(); }}>
        <ProjectPreviewDialog project={project} />
      </Dialog>}
      {dialog === "private" && <MakePrivate project={project} onClose={close} />}
      {dialog === "history" && <VersionHistory project={project} onClose={close} />}
      {dialog === "stats" && <Statistics project={project} onClose={close} />}
      {dialog === "rename" && <RenameProject project={project} onClose={close} />}
    </>
  );
}
