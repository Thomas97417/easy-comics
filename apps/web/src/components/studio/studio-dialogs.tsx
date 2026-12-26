import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { AdaptDialog } from "./adapt-dialog";
import { ProjectSettings } from "./book/reading-settings";
import { layerShortcuts, shortcutText } from "./layer-shortcuts";
import { StudioRename, type RenameTarget } from "./projects/studio-rename";
import { StudioExport } from "./studio-export";

export type StudioDialog = "adapt" | "shortcuts" | "export" | "settings" | RenameTarget;

type Props = {
  editor: ComicEditor;
  dialog: StudioDialog;
  onClose: () => void;
};

const shortcuts = [
  ["Afficher ou masquer les projets", "Ctrl / Cmd + B"],
  ["Changer de projet dans la liste", "↑ / ↓"],
  ["Déplacer le projet ciblé", "Maj + ↑ / ↓"],
  ["Fermer le projet ciblé", "Suppr"],
  ["Changer de vue dans la barre du haut", "← / →"],
  ["Fermer l’onglet de vue ciblé", "Suppr"],
  ["Redimensionner les vues depuis le séparateur", "← / →"],
  ["Annuler", "Ctrl / Cmd + Z"],
  ["Rétablir", "Ctrl / Cmd + Maj + Z"],
  ...Object.values(layerShortcuts).map((shortcut) => [shortcut.label, shortcutText(shortcut)]),
  ["Ajouter ou retirer un calque de la sélection", "Maj (Shift) + clic"],
  ["Déplacer la sélection", "Flèches · Maj pour 10 px"],
  ["Ajuster une valeur de 10 en 10", "Maj + glissement horizontal"],
  ["Suspendre l’accrochage", "Maintenir Alt (⌥ sur Mac)"],
  ["Afficher ou masquer les cotes", "M"],
  ["Sélection", "V"],
  ["Déplacer la vue", "H"],
];

export function StudioDialogs({ editor, dialog, onClose }: Props) {
  if (typeof dialog === "object") return <StudioRename target={dialog} editor={editor} onClose={onClose} />;
  if (dialog === "export") return <StudioExport editor={editor} onClose={onClose} />;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {dialog === "adapt" && <AdaptDialog comic={editor.comic} onClose={onClose} />}
      {dialog === "settings" && <ProjectSettings editor={editor} />}
      {dialog === "shortcuts" ? (
        <DialogContent className="max-h-[calc(100svh-2rem)] grid-rows-[auto_minmax(0,1fr)] rounded-xl p-5 sm:max-w-md">
          <DialogTitle>Raccourcis clavier</DialogTitle>
          <dl className="studio-scroll-area min-h-0 divide-y overflow-y-auto pr-2" tabIndex={0}>
            {shortcuts.map(([action, key]) => (
              <div key={action} className="flex items-center justify-between gap-3 py-2">
                <dt>{action}</dt>
                <dd>
                  <kbd className="rounded-md bg-muted px-1.5 py-1 text-[10px] whitespace-nowrap">{key}</kbd>
                </dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
