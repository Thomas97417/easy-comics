import { Link, useLocation } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { CloudUpload, CopyPlus, RefreshCw, History, LoaderCircle, Send } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import { useContext } from "react";
import { ProjectTabContext } from "./projects/project-tab";
import { publicationAction, unpublished } from "@/lib/comic/versions";
import { cn } from "@/lib/utils";

const saveClass = "h-8 gap-1.5 rounded-md px-2 font-semibold sm:h-[34px] sm:px-2.5";

type Props = {
  editor: ComicEditor;
  ownerId?: string;
  save: StudioSave;
  onHistory: () => void;
  onPublish: () => void;
};

export function StudioCloudSave({ editor, ownerId, save, onHistory, onPublish }: Props) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const returnTo = useLocation({ select: location => location.href });
  const { savingToCloud: saving, ready } = editor;
  const tab = useContext(ProjectTabContext);
  const { project, stale } = save;
  const reload = stale && editor.isCloudCurrent;
  const conflict = !reload && (stale || save.problem === "conflict");
  const label = reload ? "Charger la dernière version du compte" : conflict ? "Enregistrer une copie" : "Enregistrer le brouillon";
  async function saveDraft() {
    if (reload) return save.refresh();
    const saved = await save.commit(conflict ? "copy" : "manual");
    if (conflict && saved) tab?.openProject({ projet: saved._id });
  }
  const dirty = !editor.isCloudCurrent;
  const publish = publicationAction(project, dirty);
  const active = !project?.publicationId || project.publicationIsPrivate || dirty || unpublished(project);

  if (!isLoading && !isAuthenticated) return (
    <Link to="/sign-in" search={{ retour: returnTo }} aria-label="Se connecter pour enregistrer et publier"
      title="Se connecter pour enregistrer et publier" className={cn(buttonVariants({ variant: "secondary" }), saveClass)}>
      <CloudUpload className="size-4" /> <span className="hidden sm:inline">Enregistrer</span>
    </Link>
  );

  const disabled = saving || !ready || isLoading || !ownerId;
  return (
    <>
      {project && <Button variant="ghost" aria-label="Historique des versions" title="Historique des versions"
        className="hidden size-8 rounded-md lg:inline-flex" onClick={onHistory}><History /></Button>}
      <Button type="button" variant="outline" aria-label={label} title={label} disabled={disabled || (reload && !editor.canReplace)}
        onClick={() => void saveDraft()} className={saveClass}>
        {saving ? <LoaderCircle className="animate-spin" /> : reload ? <RefreshCw /> : conflict ? <CopyPlus /> : <CloudUpload />}
        <span className="hidden md:inline">{reload ? "Actualiser" : conflict ? "Créer une copie" : "Enregistrer"}</span>
      </Button>
      <Button type="button" variant={active ? "brand" : "secondary"} className={cn(saveClass, "mr-0.5")}
        disabled={disabled || stale || conflict || (!!save.cloud && !project)} onClick={onPublish} aria-label={publish} title={publish}>
        <Send />
        <span className="hidden min-[490px]:inline xl:hidden">{publish === "Publier les modifications" ? "Mettre à jour" : publish}</span>
        <span className="hidden xl:inline">{publish}</span>
      </Button>
    </>
  );
}
