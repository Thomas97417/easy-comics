import { BookOpen, Grid2X2, Plus, Redo2, Undo2 } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { rightToLeft } from "@/lib/comic/spreads";
import { cn } from "@/lib/utils";
import { PageThumbnail } from "../page-list-button";
import { SortableList, SortableRow } from "../sortable-list";
import { IconButton } from "../studio-controls";
import { ReadingSettings } from "./reading-settings";

type Props = { editor: ComicEditor; onSelect: (id: string) => void; current: string };

export function PageOverview({ editor, current, onSelect }: Props) {
  const title = useId();
  const [open, setOpen] = useState(false);
  const { comic } = editor;
  const { pages, webtoon } = comic;
  const rtl = rightToLeft(comic);
  const cover = !webtoon && comic.firstPageAlone && pages.length > 1;
  const empty = pages.filter(page => !page.layers.length).length;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger aria-label="Vue d’ensemble" title="Vue d’ensemble · Chemin de fer"
        render={<Button variant="ghost" className="h-8 cursor-pointer gap-1.5 rounded-lg px-1.5 text-xs text-muted-foreground hover:bg-background hover:text-foreground" />}>
        <Grid2X2 className={cn("size-3.5", !editor.panel?.group && "@min-[176px]/page-nav:@max-[196px]/page-nav:hidden")} />
        <span className={cn("hidden", editor.panel?.group ? "@min-[380px]/page-nav:inline" : "@min-[176px]/page-nav:inline")}>
          Vue d’ensemble
        </span>
      </DialogTrigger>
      <DialogContent className="grid h-[min(90dvh,820px)] grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-xl p-0 sm:max-w-[min(92vw,1000px)]">
        <header className="space-y-1 px-5 pt-4 pr-12 pb-3">
          <DialogTitle id={title} className="flex items-center gap-2 text-base"><Grid2X2 className="size-4 text-primary" /> Chemin de fer</DialogTitle>
          <DialogDescription className="text-xs">Glissez les miniatures pour les réorganiser. Cliquez sur une miniature pour l’ouvrir dans l’atelier.</DialogDescription>
        </header>
        <div className="flex flex-wrap items-center gap-3 border-y px-5 py-2.5 [&_[data-slot=select-trigger]]:w-43">
          <ReadingSettings editor={editor} />
          <div className="ml-auto flex items-center gap-1">
            <IconButton label="Annuler" disabled={!editor.canUndo} onClick={editor.undo}><Undo2 /></IconButton>
            <IconButton label="Rétablir" disabled={!editor.canRedo} onClick={editor.redo}><Redo2 /></IconButton>
          </div>
        </div>
        <SortableList labelledBy={title} grid={rtl ? "rtl" : "ltr"} items={pages} onMove={editor.movePage}
          className="studio-scroll-area grid min-h-0 grid-cols-2 content-start gap-y-4 overflow-y-auto overscroll-contain bg-surround p-3 sm:grid-cols-4 sm:p-5 lg:grid-cols-6">
          {cover && <li aria-hidden="true" />}
          {pages.map((page, index) => {
            const active = page.id === current;
            const start = (index + (cover ? 1 : 0)) % 2 === 0;
            return (
              <SortableRow key={page.id} id={page.id} name={page.name} grid
                className={cn("min-w-0 flex-col rounded-lg border p-1.5",
                  webtoon ? "mx-1.5" : start ? "ms-2 me-0.5" : "ms-0.5 me-2",
                  active ? "border-primary bg-accent" : "border-border bg-card hover:border-foreground/40")}>
                <button type="button" aria-current={active ? "page" : undefined} aria-label={`Ouvrir ${page.name}`}
                  className="flex w-full min-w-0 flex-1 flex-col items-center gap-2 rounded-md p-1"
                  onClick={() => { setOpen(false); onSelect(page.id); }}>
                  <PageThumbnail page={page} className="h-36 w-full sm:h-44" previewWidth={240} />
                  <span dir="ltr" className="flex w-full items-center gap-1.5 text-left text-[11px]">
                    <span className={cn("rounded px-1.5 py-0.5 font-semibold tabular-nums", active ? "bg-primary text-primary-foreground" : "bg-muted")}>{index + 1}</span>
                    <span className="truncate font-medium">{page.name}</span>
                  </span>
                  {!page.layers.length && <span className="absolute top-12 rounded-md bg-background/90 px-2 py-0.5 text-[10px] text-muted-foreground">Vide</span>}
                </button>
              </SortableRow>
            );
          })}
        </SortableList>
        <footer className="flex flex-wrap items-center gap-2 border-t px-4 py-3">
          <span className="me-auto text-muted-foreground">
            {pages.length} {webtoon ? "séquence" : "page"}{pages.length > 1 ? "s" : ""}
            {empty > 0 && ` · ${empty} vide${empty > 1 ? "s" : ""}`}
          </span>
          {!webtoon && <Button variant="outline" className="rounded-md"
            onClick={() => { editor.setSpreadMode(!editor.spreadMode); setOpen(false); onSelect(editor.page.id); }}>
            <BookOpen /> {editor.spreadMode ? "Page simple" : "Double page"}
          </Button>}
          <Button className="rounded-md" onClick={() => editor.addPage()}>
            <Plus /> {webtoon ? "Ajouter une séquence" : "Ajouter une page"}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
