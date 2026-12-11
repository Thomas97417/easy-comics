import {
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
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

const actionGroups: { label: string; names: LayerActionName[] }[] = [
  { label: "Sélection", names: ["selectAll", "duplicate", "lock", "remove"] },
  { label: "Groupes", names: ["group", "ungroup", "collapse", "expand"] },
];

export function LayerToolbar({
  actions,
  selectedCount,
}: {
  actions: LayerActions;
  selectedCount: number;
}) {
  const icons = {
    selectAll: ListChecks,
    group: FolderPlus,
    ungroup: Ungroup,
    duplicate: Copy,
    remove: Trash2,
    lock: actions.lock.pressed ? LockKeyhole : LockKeyholeOpen,
    collapse: ChevronsDownUp,
    expand: ChevronsUpDown,
  };

  return (
    <div
      role="group"
      aria-label="Actions sur les calques"
      className="studio-toolbar mb-3 grid shrink-0 gap-1 rounded-xl border bg-background p-1.5 [@media(max-height:540px)]:mb-1 [@media(max-height:540px)]:grid-cols-2 [@media(max-height:540px)]:px-1 [@media(max-height:540px)]:py-0.5"
    >
      {actionGroups.map(({ label, names }, index) => (
        <div
          key={label}
          role="group"
          aria-label={label}
          className={cn(
            "grid min-w-0 grid-cols-4 gap-1 [@media(max-height:540px)]:gap-px",
            index > 0 &&
              "border-t pt-1 [@media(max-height:540px)]:border-t-0 [@media(max-height:540px)]:border-l [@media(max-height:540px)]:pt-0 [@media(max-height:540px)]:pl-1",
          )}
        >
          {names.map((name) => {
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
                disabled={action.disabled}
                className={cn(
                  "h-8 w-full rounded-lg [@media(max-height:540px)]:h-6",
                  name === "remove" && "hover:bg-destructive/10 hover:text-destructive",
                )}
                onClick={action.run}
              >
                <Icon aria-hidden="true" />
              </IconButton>
            );
          })}
        </div>
      ))}
      <span className="sr-only" role="status">
        {selectedCount} {selectedCount === 1 ? "calque sélectionné" : "calques sélectionnés"}
      </span>
    </div>
  );
}
