import { Link, useLocation } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { LoaderCircle } from "lucide-react";
import { useContext } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import { publicationAction, unpublished } from "@/lib/comic/versions";
import { cn } from "@/lib/utils";
import { ProjectTabContext } from "./projects/project-tab";

const actionClass = "h-8 cursor-pointer rounded-lg border-transparent px-3 text-xs font-semibold shadow-none active:translate-0 pointer-coarse:h-10 @max-[670px]/studio:max-w-32 @max-[670px]/studio:whitespace-normal @max-[670px]/studio:leading-tight @max-[670px]/studio:px-2";
const firstSave = "Enregistrer sur mon compte";

function SaveLabel({ label }: { label: string }) {
  if (label !== firstSave) return label;
  return <>
    <span className="hidden @min-[1050px]/studio:inline">{firstSave}</span>
    <span className="@min-[1050px]/studio:hidden">Enregistrer</span>
  </>;
}

type Props = {
  editor: ComicEditor;
  save: StudioSave;
  preparing: boolean;
  onPublish: () => void;
};

export function StudioCloudSave({ editor, save, preparing, onPublish }: Props) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const returnTo = useLocation({ select: location => location.href });
  const tab = useContext(ProjectTabContext);
  const { project, stale, problem, modified } = save;
  const { isCloudCurrent, savingToCloud } = editor;
  const busy = preparing || savingToCloud;
  const disabled = busy || !editor.ready || isLoading || !tab?.ownerId;

  if (!isLoading && !isAuthenticated) return (
    <Link to="/sign-in" search={{ retour: returnTo }} title="Se connecter pour enregistrer sur le compte"
      className={cn(buttonVariants({ variant: "brand" }), actionClass)} aria-label={firstSave}><SaveLabel label={firstSave} /></Link>
  );

  function action(label: string, onClick: (() => void) | undefined, variant: "brand" | "outline" = "brand") {
    return (
      <Button type="button" variant={variant} className={actionClass} aria-label={label}
        disabled={disabled || !onClick} aria-busy={busy} onClick={onClick}>
        {busy && <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin max-[370px]:hidden" />}
        <SaveLabel label={label} />
      </Button>
    );
  }

  if (stale && isCloudCurrent) return action("Actualiser le brouillon", editor.canReplace ? () => void save.refresh() : undefined);
  if (stale || problem === "conflict" || project === null) {
    return action("Enregistrer une copie", async () => {
      const copy = await save.commit("copy");
      if (copy) tab?.openProject({ projet: copy._id });
    });
  }
  if (problem) return action("Réessayer", () => void save.commit("manual"));
  if (!save.cloud) return action(firstSave, () => void save.commit("manual"));
  if (!project) return action("Chargement…", undefined, "outline");
  if (project.scheduledAt) return action("Gérer la programmation", onPublish, "outline");
  if (project.publicationId && !project.publicationIsPrivate && !modified && !unpublished(project)) {
    return (
      <Link to="/publications/$publicationId" params={{ publicationId: project.publicationId }}
        target="_blank" rel="noopener" className={cn(buttonVariants({ variant: "outline" }), actionClass)}>
        Voir en ligne
      </Link>
    );
  }
  return action(publicationAction(project, modified), onPublish);
}
