import { useState } from "react";
import { maxComicTitleLength } from "@my-better-t-app/backend/comic-file";
import { PagePreview, PreviewDialog } from "@/components/comics/page-preview";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { AdaptDialog } from "./adapt-dialog";
import { layerShortcuts, shortcutText } from "./layer-shortcuts";
import type { StudioDialog } from "./studio-header";

type Props = {
  editor: ComicEditor;
  dialog: StudioDialog;
  onClose: () => void;
};

function Preview({ editor }: Pick<Props, "editor">) {
  return (
    <PreviewDialog title={editor.comic.title}>
      <PagePreview webtoon={editor.comic.webtoon} pages={editor.comic.pages} startPageId={editor.page.id} />
    </PreviewDialog>
  );
}

function Rename({ editor, onClose }: Omit<Props, "dialog">) {
  const [title, setTitle] = useState(editor.comic.title);
  return (
    <DialogContent className="rounded-xl p-5">
      <DialogHeader>
        <DialogTitle>Renommer le projet</DialogTitle>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) return;
          editor.rename(title.trim());
          onClose();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="studio-project-name">Nom du projet</Label>
          <Input
            id="studio-project-name"
            maxLength={maxComicTitleLength}
            value={title}
            onChange={(event) => setTitle(event.currentTarget.value)}
          />
        </div>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" className="rounded-lg" />}>
            Annuler
          </DialogClose>
          <Button type="submit" className="rounded-lg" disabled={!title.trim()}>
            Enregistrer
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

const shortcuts = [
  ["Changer de projet dans la barre d’onglets", "← / →"],
  ["Déplacer l’onglet ciblé", "Maj + ← / →"],
  ["Fermer l’onglet ciblé", "Suppr"],
  ["Annuler", "Ctrl / Cmd + Z"],
  ["Rétablir", "Ctrl / Cmd + Maj + Z"],
  ...Object.values(layerShortcuts).map((shortcut) => [shortcut.label, shortcutText(shortcut)]),
  ["Ajouter ou retirer un calque de la sélection", "Maj (Shift) + clic"],
  ["Déplacer la sélection", "Flèches · Maj pour 10 px"],
  ["Suspendre l’accrochage", "Maintenir Alt (⌥ sur Mac)"],
  ["Afficher ou masquer les cotes", "M"],
  ["Sélection", "V"],
  ["Déplacer la vue", "H"],
];

export function StudioDialogs({ editor, dialog, onClose }: Props) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {dialog === "adapt" && <AdaptDialog comic={editor.comic} onClose={onClose} />}
      {dialog === "preview" ? <Preview editor={editor} /> : null}
      {dialog === "rename" ? <Rename editor={editor} onClose={onClose} /> : null}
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
