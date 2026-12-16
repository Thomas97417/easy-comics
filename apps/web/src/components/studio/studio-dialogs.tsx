import { useNavigate } from "@tanstack/react-router";
import { sampleBySlug, webtoonSamples } from "@my-better-t-app/backend/collection/webtoons";
import { useState } from "react";
import { maxComicTitleLength } from "@my-better-t-app/backend/comic-file";
import { FormatPicker } from "../comics/format-picker";
import { PagePreview, PreviewDialog } from "@/components/comics/page-preview";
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
import { AdaptDialog } from "./adapt-dialog";
import { layerShortcuts, shortcutText } from "./layer-shortcuts";
import type { StudioDialog } from "./studio-header";

type Props = {
  editor: ComicEditor;
  dialog: StudioDialog;
  onClose: () => void;
  openSeparateDraft?: (example: boolean, webtoon?: boolean) => void;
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

function ReplaceComic({ editor, dialog, onClose, openSeparateDraft }: Props) {
  const blank = dialog === "new";
  const navigate = useNavigate();
  const [webtoon, setWebtoon] = useState(!!editor.comic.webtoon);
  return (
    <DialogContent className="rounded-xl p-5">
      <DialogHeader>
        <DialogTitle>{blank ? "Nouveau projet" : "Ouvrir un exemple"}</DialogTitle>
        <DialogDescription>
          {openSeparateDraft
            ? "Un nouveau brouillon s’ouvrira dans l’atelier."
            : "Vous pourrez retrouver le brouillon précédent avec Annuler dans la barre d’outils."}
        </DialogDescription>
      </DialogHeader>
      <FormatPicker webtoon={webtoon} onChange={setWebtoon} />
      {!blank && webtoon && (
        <div className="grid gap-2">
          <p className="text-sm font-medium">Ouvrir une copie dans un nouveau brouillon</p>
          {webtoonSamples.map((story) => (
            <Button key={story.slug} type="button" variant="outline" className="justify-between" onClick={() => {
              onClose();
              void navigate({ to: "/atelier", search: { brouillon: crypto.randomUUID(), webtoon: true, exemple: story.slug } });
            }}>
              {story.title}<span className="truncate text-xs text-muted-foreground">
                {"chapter" in story ? `${sampleBySlug(story.seriesSlug)?.title} · Ch. ${story.chapter}` : story.tags[0]}
              </span>
            </Button>
          ))}
        </div>
      )}
      <DialogFooter>
        <DialogClose render={<Button variant="outline" className="rounded-lg" />}>
          Annuler
        </DialogClose>
        <Button
          className="rounded-lg"
          onClick={() => {
            if (openSeparateDraft) openSeparateDraft(!blank, webtoon);
            else if (blank) editor.newComic(webtoon);
            else editor.openSample(webtoon);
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
      {dialog === "adapt" && <AdaptDialog comic={editor.comic} />}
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
