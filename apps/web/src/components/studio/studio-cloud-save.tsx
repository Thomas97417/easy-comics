import { Link, useLocation, type LinkComponentProps } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { CalendarClock, CloudUpload, Copy, ExternalLink, LoaderCircle, RefreshCw, Send, type LucideIcon } from "lucide-react";
import { useContext } from "react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import { publicationAction, unpublished } from "@/lib/comic/versions";
import { cn } from "@/lib/utils";
import { ProjectTabContext } from "./projects/project-tab";
import { IconButton } from "./studio-controls";

export type CloudActionProps = {
  editor: ComicEditor;
  save: StudioSave;
  preparing: boolean;
  onPublish: () => void;
};

export function StudioCloudSave({ editor, save, preparing, onPublish, menu }: CloudActionProps & { menu?: boolean }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const returnTo = useLocation({ select: location => location.href });
  const tab = useContext(ProjectTabContext);
  const { project, stale, problem, modified } = save;
  const { isCloudCurrent, savingToCloud } = editor;
  const busy = preparing || savingToCloud;
  const firstSave = "Enregistrer sur mon compte";
  const classes = cn(
    "size-7 shrink-0 rounded-md text-muted-foreground hover:bg-foreground/10 hover:text-primary pointer-coarse:size-8",
    !busy && !stale && !problem && project !== null &&
      "pointer-fine:opacity-0 group-hover/project:opacity-100 group-focus-within/project:opacity-100 focus-visible:opacity-100",
  );

  function link(label: string, Icon: LucideIcon, destination: LinkComponentProps) {
    if (menu) return <DropdownMenuItem render={<Link {...destination} />}><Icon /> {label}</DropdownMenuItem>;
    return (
      <Link {...destination} aria-label={label} title={label}
        className={cn(classes, "inline-flex items-center justify-center focus-visible:ring-2 focus-visible:ring-ring")}>
        <Icon className="size-4" />
      </Link>
    );
  }

  function action(label: string, Icon: LucideIcon, onClick?: () => void) {
    const disabled = busy || !editor.ready || isLoading || !tab?.ownerId || !onClick;
    const icon = busy ? <LoaderCircle className="animate-spin" /> : <Icon />;
    if (menu) return <DropdownMenuItem disabled={disabled} onClick={onClick}>{icon} {label}</DropdownMenuItem>;
    return <IconButton label={label} className={classes} disabled={disabled} aria-busy={busy} onClick={onClick}>{icon}</IconButton>;
  }

  if (!isLoading && !isAuthenticated) {
    return link(firstSave, CloudUpload, { to: "/sign-in", search: { retour: returnTo } });
  }
  if (stale && isCloudCurrent) {
    return action("Actualiser le brouillon", RefreshCw, editor.canReplace ? () => void save.refresh() : undefined);
  }
  if (stale || problem === "conflict" || project === null) {
    return action("Enregistrer une copie", Copy, async () => {
      const copy = await save.commit("copy");
      if (copy) tab?.openProject({ projet: copy._id });
    });
  }
  if (problem) return action("Réessayer", RefreshCw, () => void save.commit("manual"));
  if (!save.cloud) return action(firstSave, CloudUpload, () => void save.commit("manual"));
  if (!project) return action("Chargement…", LoaderCircle);
  if (project.scheduledAt) return action("Gérer la programmation", CalendarClock, onPublish);
  if (project.publicationId && !project.publicationIsPrivate && !modified && !unpublished(project)) {
    return link("Voir en ligne", ExternalLink, {
      to: "/publications/$publicationId", params: { publicationId: project.publicationId }, target: "_blank", rel: "noopener",
    });
  }
  return action(publicationAction(project, modified), Send, onPublish);
}
