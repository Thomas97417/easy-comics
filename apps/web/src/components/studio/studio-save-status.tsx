import { CircleCheck, LoaderCircle, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import { publicationStatus, unpublished } from "@/lib/comic/versions";
import { cn } from "@/lib/utils";
import { LatestDraft } from "./latest-draft";

type Props = { editor: ComicEditor; save: StudioSave };

function status({ editor, save }: Props, localPending: boolean) {
  const { project, stale, problem, cloud, modified } = save;
  const { isCloudCurrent, savingToCloud, saveStatus } = editor;
  if (!editor.ready) return { text: "Ouverture du brouillon…", pending: true };
  if (project === null) return { text: "Projet introuvable sur le compte", warning: true };
  if (stale || problem === "conflict") {
    if (!project) return { text: "Recherche du brouillon sur le compte…", pending: true };
    return { text: "Brouillon plus récent sur le compte", warning: true, latest: project };
  }
  if (problem && !savingToCloud) {
    return { text: saveStatus === "saved" ? "Enregistré sur cet appareil uniquement" : "Échec de l’enregistrement", warning: true };
  }
  if (saveStatus === "failed" && !(cloud && isCloudCurrent)) {
    return { text: "Échec de l’enregistrement sur cet appareil", warning: true };
  }
  const pending = savingToCloud || (localPending && !(cloud && isCloudCurrent));
  if (!project) {
    if (pending) return { text: "Enregistrement…", pending };
    if (cloud) return { text: "Chargement du projet…", pending: true };
    return { text: "Enregistré sur cet appareil" };
  }

  const saved = pending ? "Enregistrement…" : isCloudCurrent ? "Enregistré" : "Sur cet appareil";
  if (project.scheduledAt) return { text: `${saved} · ${publicationStatus(project, modified)}`, pending };
  if (!project.publicationId) {
    return { text: pending || !isCloudCurrent ? `${saved} · Brouillon privé` : "Brouillon privé enregistré", pending };
  }
  const changed = modified || unpublished(project);
  const visibility = project.publicationIsPrivate ? "Hors ligne" : "En ligne";
  if (changed && !project.publicationIsPrivate && (project.publishedRevision !== undefined || modified)) {
    return { text: `${saved} · Modifications non publiées`, pending };
  }
  const note = !changed ? "" : project.publishedRevision === undefined ? " · Brouillon à vérifier" : " · Brouillon modifié";
  return { text: `${saved} · ${visibility}${note}`, pending };
}

export function StudioSaveStatus(props: Props) {
  // Les écritures IndexedDB très brèves ne doivent pas faire clignoter le statut à chaque frappe.
  const [localPending, setLocalPending] = useState(false);
  const writing = props.editor.saveStatus === "saving";
  useEffect(() => {
    if (!writing) {
      setLocalPending(false);
      return;
    }
    const timer = window.setTimeout(() => setLocalPending(true), 400);
    return () => window.clearTimeout(timer);
  }, [writing]);
  const { text, pending, warning, latest } = status(props, writing && localPending);
  const Icon = warning ? TriangleAlert : pending ? LoaderCircle : CircleCheck;
  return (
    <div className={cn(
      "@container flex items-start gap-1.5 px-1.5 text-[11px] leading-4 font-medium sm:px-2 sm:text-[11.5px]",
      warning ? "text-destructive" : "text-muted-foreground",
    )}>
      <Icon aria-hidden="true" className={cn("mt-px size-3.5 shrink-0",
        pending ? "motion-safe:animate-spin" : !warning && "text-emerald-700 dark:text-emerald-400")} />
      <span role="status" title={text} className={warning ? undefined : "truncate"}>{text}</span>
      {latest && <LatestDraft {...props} project={latest} />}
    </div>
  );
}
