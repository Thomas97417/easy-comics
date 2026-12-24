import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import { AdaptDialog } from "./adapt-dialog";
import { ProjectSettings } from "./book/reading-settings";
import { layerShortcuts, shortcutText } from "./layer-shortcuts";
import { StudioRename } from "./projects/studio-rename";
import { ScriptEditor } from "./script/script-editor";
import { StudioExport } from "./studio-export";
import { StudioPreview } from "./studio-preview";
import type { StudioDialog } from "./studio-header";

type Props = {
  editor: ComicEditor;
  save: StudioSave;
  dialog: StudioDialog;
  onLocate: (pageId: string, ids: string[]) => void;
  onClose: () => void;
};

const shortcuts = [
  ["Changer de projet dans la barre d’onglets", "← / →"],
  ["Déplacer l’onglet ciblé", "Maj + ← / →"],
  ["Fermer l’onglet ciblé", "Suppr"],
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

export function StudioDialogs({ editor, save, dialog, onLocate, onClose }: Props) {
  if (typeof dialog === "object") return <StudioRename target={dialog} editor={editor} onClose={onClose} />;
  if (dialog === "export") return <StudioExport editor={editor} onClose={onClose} />;
  if (dialog === "script") return <ScriptEditor key={editor.draftKey} editor={editor} save={save} onLocate={onLocate} onClose={onClose} />;
  if (dialog === "preview") {
    return <StudioPreview comic={editor.comic} startPageId={editor.page.id} startSpread={editor.spreadMode} onClose={onClose} />;
  }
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
