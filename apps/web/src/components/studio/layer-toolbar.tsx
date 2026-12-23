import {
  ClipboardPaste,
  Copy,
  CopyPlus,
  FolderPlus,
  ListChecks,
  LockKeyhole,
  LockKeyholeOpen,
  Trash2,
  Ungroup,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ariaShortcut, layerShortcuts, shortcutText } from "./layer-shortcuts";
import type { LayerActionName } from "./layer-shortcuts";
import { IconButton } from "./studio-controls";
import type { LayerActions } from "./use-layer-panel";

const toolbarActions = [
  "selectAll",
  "copy",
  "paste",
  "group",
  "ungroup",
  "duplicate",
  "remove",
  "lock",
] as const satisfies readonly LayerActionName[];

export function LayerToolbar({
  actions,
  selectedCount,
  readOnly,
}: {
  actions: LayerActions;
  selectedCount: number;
  readOnly: boolean;
}) {
  const icons = {
    selectAll: ListChecks,
    copy: Copy,
    paste: ClipboardPaste,
    group: FolderPlus,
    ungroup: Ungroup,
    duplicate: CopyPlus,
    remove: Trash2,
    lock: actions.lock.pressed ? LockKeyhole : LockKeyholeOpen,
  };

  return (
    <div
      role="group"
      aria-label="Actions sur les calques"
      className="mb-2 grid shrink-0 grid-cols-8 items-center gap-px [@media(max-height:540px)]:mb-1"
    >
      {toolbarActions.map((name) => {
        const shortcut = layerShortcuts[name];
        const action = actions[name];
        const Icon = icons[name];
        return (
          <IconButton
            key={name}
            label={shortcut.label}
            title={`${shortcut.label} (${shortcutText(shortcut)})`}
            aria-keyshortcuts={ariaShortcut(shortcut)}
            aria-pressed={action.pressed}
            disabled={readOnly || action.disabled}
            className={cn(
              "h-8 w-full rounded-lg [@media(max-height:540px)]:h-7",
              name === "remove" && "hover:bg-destructive/10 hover:text-destructive",
            )}
            onClick={action.run}
          >
            <Icon aria-hidden="true" />
          </IconButton>
        );
      })}
      <span className="sr-only" role="status">
        {selectedCount} {selectedCount === 1 ? "calque sélectionné" : "calques sélectionnés"}
      </span>
    </div>
  );
}
