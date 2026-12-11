import { useState } from "react";
import { maxComicTitleLength } from "@my-better-t-app/backend/comic-file";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { ComicSurface } from "./comic-surface";
import { layerShortcuts, shortcutText } from "./layer-shortcuts";
import { IconButton } from "./studio-controls";
import type { StudioDialog } from "./studio-header";

type Props = {
  editor: ComicEditor;
  dialog: StudioDialog;
  onClose: () => void;
  openSeparateDraft?: (example: boolean) => void;
};

function Preview({ editor }: Pick<Props, "editor">) {
  const pages = editor.comic.pages;
  const [index, setIndex] = useState(
    Math.max(
      0,
      pages.findIndex((page) => page.id === editor.page.id),
    ),
  );
  const page = pages[index];
  return (
    <DialogContent className="h-[min(90svh,950px)] max-w-[min(94vw,880px)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-xl p-0 sm:max-w-[min(94vw,880px)]">
      <DialogHeader className="border-b px-4 py-3.5">
        <DialogTitle>Aperçu</DialogTitle>
        <DialogDescription>{editor.comic.title}</DialogDescription>
      </DialogHeader>
      <div className="flex min-h-0 items-center justify-center bg-muted p-3 sm:p-5">
        <ComicSurface
          page={page}
          label={`Aperçu · ${page.name}`}
          className="studio-paper block h-auto max-h-full w-auto max-w-full object-contain"
        />
      </div>
      <div className="flex items-center justify-center gap-3 border-t px-3 py-2">
        <IconButton
          label="Page précédente"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          <ChevronLeft />
        </IconButton>
        <span className="min-w-16 text-center text-xs tabular-nums text-muted-foreground">
          {index + 1} / {pages.length}
        </span>
        <IconButton
          label="Page suivante"
          disabled={index >= pages.length - 1}
          onClick={() => setIndex(index + 1)}
        >
          <ChevronRight />
        </IconButton>
      </div>
    </DialogContent>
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

function ReplaceComic({ editor, dialog, onClose, openSeparateDraft }: Props) {
  const blank = dialog === "new";
  return (
    <DialogContent className="rounded-xl p-5">
      <DialogHeader>
        <DialogTitle>{blank ? "Nouveau projet" : "Ouvrir la planche d’exemple"}</DialogTitle>
        <DialogDescription>
          {openSeparateDraft
            ? "Un nouveau brouillon s’ouvrira dans l’atelier."
            : "Vous pourrez retrouver le brouillon précédent avec Annuler dans la barre d’outils."}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" className="rounded-lg" />}>
          Annuler
        </DialogClose>
        <Button
          className="rounded-lg"
          onClick={() => {
            if (openSeparateDraft) openSeparateDraft(!blank);
            else if (blank) editor.newComic();
            else editor.openSample();
            onClose();
          }}
        >
          {blank ? "Créer le projet" : "Ouvrir l’exemple"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

const shortcuts = [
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

export function StudioDialogs({ editor, dialog, onClose, openSeparateDraft }: Props) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {dialog === "preview" ? <Preview editor={editor} /> : null}
      {dialog === "rename" ? <Rename editor={editor} onClose={onClose} /> : null}
      {dialog === "new" || dialog === "sample" ? (
        <ReplaceComic dialog={dialog} editor={editor} onClose={onClose} openSeparateDraft={openSeparateDraft} />
      ) : null}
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
