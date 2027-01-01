import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionArgs } from "convex/server";
import { useMutation } from "convex/react";
import { Archive, ArchiveRestore, BookOpen, Copy, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { loadComicDraft, saveComicDraft, type SavedProject } from "@/lib/comic/cloud";
import { moveDraft } from "@/lib/comic/draft-folders";
import { comicActionMessage } from "@/lib/comic/errors";
import type { Project } from "@/lib/comic/project-groups";
import { copyTitle } from "@/lib/comic/project-import";
import { hasLocalChanges, removeProjectCache } from "@/lib/comic/storage";
import { unpublished } from "@/lib/comic/versions";
import { ComicDialogContent } from "../comic-dialog";
import { CreationSource } from "./creation-details";

const organize = api.comicProjects.organizeProject;
export type Operation = FunctionArgs<typeof organize>["operation"] | "duplicate" | "reading";

const titles = {
  reading: "Synchroniser la lecture",
  archive: "Archiver le projet", trash: "Mettre à la corbeille", restore: "Restaurer le projet",
  purge: "Supprimer définitivement", duplicate: "Dupliquer le projet",
};
const messages = {
  reading: "Réglages de lecture synchronisés.",
  archive: "Projet archivé.", trash: "Projet placé dans la corbeille.", restore: "Projet restauré.",
  purge: "Projet supprimé.", duplicate: "Copie privée créée dans Mes créations.",
};
const explanations = {
  reading: "Ce chapitre a été publié avant la prise en charge des réglages de lecture. Appliquer le sens de lecture et le placement de la première page du brouillon enregistré sans modifier les images ni la visibilité ?",
  archive: "Le projet quittera l’atelier et pourra être restauré depuis les archives. Sa visibilité publique restera inchangée.",
  trash: "Le chapitre sera mis hors ligne et toute sortie programmée sera annulée. Le projet pourra être restauré depuis la corbeille.",
  restore: "Vous pourrez de nouveau modifier le projet. Tout chapitre hors ligne restera privé.",
  purge: "Le projet, ses versions, ses conversations avec l’assistant, le chapitre associé et ses commentaires seront supprimés. Les fiches partagées de la série seront conservées. Cette opération est irréversible.",
  duplicate: "Une copie privée du dernier brouillon enregistré sur votre compte sera créée avec ses calques, sans historique ni publication.",
};
const localExplanations = {
  trash: "Le brouillon pourra être restauré depuis la corbeille de cet appareil.",
  restore: "Le brouillon rejoindra les projets de cet appareil.",
  purge: "Le brouillon et ses calques seront définitivement supprimés de cet appareil.",
};
type StoredOperation = keyof typeof localExplanations;
type Props = { project: SavedProject };

export function OrganizationItems({ project, onSelect }: Props & { onSelect: (operation: Operation) => void }) {
  return <>
    {project.live?.missingReadingSettings && !unpublished(project) && (
      <DropdownMenuItem onClick={() => onSelect("reading")}><BookOpen /> Synchroniser la lecture</DropdownMenuItem>
    )}
    <DropdownMenuItem onClick={() => onSelect("duplicate")}><Copy /> Dupliquer</DropdownMenuItem>
    <DropdownMenuSeparator />
    {!project.scheduledAt && <DropdownMenuItem onClick={() => onSelect("archive")}><Archive /> Archiver</DropdownMenuItem>}
    <DropdownMenuItem className="text-destructive" onClick={() => onSelect("trash")}><Trash2 /> Mettre à la corbeille</DropdownMenuItem>
  </>;
}

export function OrganizationDialog({ project: initial, operation, onClose }: {
  project: Project; operation: Operation; onClose: () => void;
}) {
  const [project] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const move = useMutation(organize);
  const syncReading = useMutation(api.comicProjects.syncReadingSettings);
  const stored = operation === "trash" || operation === "restore" || operation === "purge";
  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      if (!("_id" in project)) {
        if (!stored || !project.folder) return;
        await moveDraft(project, project.folder, operation);
      } else if (operation === "duplicate" || operation === "reading") {
        const comic = await loadComicDraft(project);
        if (operation === "reading") await syncReading({
          projectId: project._id, version: project.publicationVersion ?? 1, revision: project.revision,
          readingDirection: comic.readingDirection ?? "ltr", firstPageAlone: !!comic.firstPageAlone,
        });
        else await saveComicDraft({ ...comic, title: copyTitle(project.title), targetSeries: project.seriesId ?? project.targetSeries },
          crypto.randomUUID(), 0);
      } else {
        if ((operation === "archive" || operation === "trash") && await hasLocalChanges(project)) {
          setError("Enregistrez les modifications locales de ce projet dans l’atelier avant de continuer.");
          return;
        }
        await move({ operation, projectId: project._id, revision: project.revision,
          version: project.publicationVersion, scheduledAt: project.scheduledAt });
        if (operation === "purge") await removeProjectCache(project).catch(() => toast.error("Cache local inaccessible."));
      }
      toast.success(messages[operation]);
      onClose();
    } catch (failure) {
      setError(comicActionMessage(failure, "Impossible de terminer cette action. Réessayez."));
    } finally {
      setBusy(false);
    }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <ComicDialogContent title={titles[operation]} description={project.title} busy={busy}>
      <div className="space-y-5 p-5 text-sm leading-relaxed">
        <p>{!("_id" in project) && stored ? localExplanations[operation] : explanations[operation]}</p>
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={onClose}>Annuler</Button>
          <Button variant={operation === "purge" || operation === "trash" ? "destructive" : "default"}
            disabled={busy} onClick={() => void confirm()}>{busy ? "En cours…" : titles[operation]}</Button>
        </div>
      </div>
    </ComicDialogContent>
  </Dialog>;
}

export function StoredProjectCard({ project }: { project: Project }) {
  const [operation, setOperation] = useState<StoredOperation>();
  const trashed = project.folder === "trash";
  return <li className="flex flex-wrap items-center justify-between gap-3 py-3">
    <div className="min-w-0">
      <h3 className="text-sm font-bold wrap-anywhere">{project.title}</h3>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <CreationSource project={project} />
        {"_id" in project && (project.publicationId && !project.publicationIsPrivate ? "En ligne" : "Privé")}
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-1">
      <Button size="sm" variant="outline" onClick={() => setOperation("restore")}><ArchiveRestore /> Restaurer</Button>
      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setOperation(trashed ? "purge" : "trash")}>
        <Trash2 /> {trashed ? "Supprimer définitivement" : "Corbeille"}
      </Button>
    </div>
    {operation && <OrganizationDialog operation={operation} project={project} onClose={() => setOperation(undefined)} />}
  </li>;
}
