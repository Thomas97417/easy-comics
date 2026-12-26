import { CloudUpload, Download, FolderOpen, History, MessageCircle, Pencil, Settings2, Smartphone } from "lucide-react";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import type { ConversationSummary } from "../agent/types";
import { StudioCloudSave, type CloudActionProps } from "../studio-cloud-save";
import type { StudioDialog } from "../studio-dialogs";
import { renameLabels, type RenameTarget } from "./studio-rename";

export type MenuActions = CloudActionProps & {
  conversations?: ConversationSummary[];
  onHistory: () => void;
  openDialog: (dialog: StudioDialog) => void;
};

export function ProjectMenuItems({ editor, save, preparing, onPublish, openDialog, onHistory, chapter, conversations }:
  MenuActions & { chapter?: number }) {
  const { title, pages, webtoon } = editor.comic;
  const count = conversations?.length ?? 0;
  const working = conversations?.filter(item => item.working).length;
  const Icon = webtoon ? Smartphone : FolderOpen;
  const target: RenameTarget = chapter !== undefined ? {
    rename: "chapter",
    online: !!save.project?.publicationId && !save.project.publicationIsPrivate,
    scheduled: !!save.project?.scheduledAt,
  } : { rename: "project" };
  const canSave = save.project && !editor.isCloudCurrent && !save.stale && !save.problem;
  return (
    <>
      <div className="flex min-w-0 gap-2.5 px-2 py-2">
        <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="text-sm font-semibold wrap-anywhere">{title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {webtoon ? "Webtoon" : "BD"} · {pages.length} {webtoon ? "séquence" : "page"}{pages.length > 1 ? "s" : ""}
            {chapter !== undefined && " · Chapitre " + chapter}
          </p>
          {count > 0 && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <MessageCircle className="size-3.5" />
              {count} conversation{count > 1 ? "s" : ""}{working ? " · " + working + " en cours" : ""}
            </p>
          )}
        </div>
      </div>
      <DropdownMenuSeparator className="my-1" />
      <StudioCloudSave menu editor={editor} save={save} preparing={preparing} onPublish={onPublish} />
      {save.project && (
        <DropdownMenuItem onClick={onHistory}>
          <History /> Historique des versions
        </DropdownMenuItem>
      )}
      {canSave && (
        <DropdownMenuItem disabled={editor.savingToCloud} onClick={() => void save.commit("manual")}>
          <CloudUpload /> Enregistrer maintenant
        </DropdownMenuItem>
      )}
      {save.project && !save.problem && !save.stale && (
        <p className="px-2 py-1.5 text-xs text-muted-foreground">Enregistrement automatique sur votre compte</p>
      )}
      <DropdownMenuSeparator className="my-1" />
      <DropdownMenuItem onClick={() => openDialog(target)}>
        <Pencil /> {renameLabels[target.rename].action}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => openDialog("settings")}>
        <Settings2 /> Paramètres du projet
      </DropdownMenuItem>
      {!editor.comic.webtoon && (
        <DropdownMenuItem onClick={() => openDialog("adapt")}>
          <Smartphone /> Adapter en webtoon
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onClick={() => openDialog("export")}>
        <Download /> Exporter
      </DropdownMenuItem>
      <DropdownMenuSeparator className="my-1" />
    </>
  );
}
