import { BookOpen, Download, Library, MessagesSquare, Workflow } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { downloadBlob } from "@/lib/comic/export";
import { scriptText } from "@/lib/comic/script";
import { planText } from "@/lib/comic/story/plan";
import { StoryBoard } from "./board/story-board";
import { Manuscript } from "./manuscript";
import type { Locate } from "./script-page";
import { useStory } from "./story-studio";

const views = [
  { id: "series", label: "Série", Icon: Library },
  { id: "chapter", label: "Chapitre", Icon: Workflow },
  { id: "pages", label: "Pages et dialogues", Icon: MessagesSquare },
] as const;

export function ScriptEditor({ editor, onLocate, onClose }: {
  editor: ComicEditor;
  onLocate: Locate;
  onClose: () => void;
}) {
  const { comic } = editor;
  const { view, show, series, focus } = useStory();
  const body = useRef<HTMLDivElement>(null);
  const title = view === "series" ? series.series?.title ?? "Série · " + comic.title : comic.title;
  function commitField() {
    const field = document.activeElement;
    if (field instanceof HTMLElement && body.current?.contains(field)) field.blur();
  }

  function download() {
    const text = view === "series" ? title + "\n\n" + planText(series.plan) : scriptText(comic);
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    downloadBlob(blob, title + " – Scénario", "txt");
  }

  return (
    <Dialog open onOpenChange={open => {
      if (open) return;
      commitField();
      if (view !== "pages") show(view);
      onClose();
    }}>
      <DialogContent ref={body} initialFocus={false} onKeyDown={event => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) commitField();
      }} className="flex h-[min(94dvh,1060px)] flex-col gap-0 overflow-hidden rounded-xl p-0 max-sm:h-dvh max-sm:max-w-full max-sm:rounded-none sm:max-w-[min(96vw,1540px)]">
        <Tabs value={view} onValueChange={value => {
          const tab = views.find(t => t.id === value);
          if (tab && tab.id !== view) show(tab.id);
        }} className="min-h-0 flex-1 gap-0">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 md:grid md:grid-cols-[1fr_auto_1fr] md:gap-4">
            <div className="min-w-0 max-md:pr-9">
              <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
                <BookOpen className="size-4 text-primary" /> Scénario et dialogues
              </DialogTitle>
              <DialogDescription className="mt-1 truncate text-xs">{title}</DialogDescription>
            </div>
            <TabsList aria-label="Vues du scénario" className="rounded-lg max-md:order-last max-md:w-full">
              {views.map(({ id, label, Icon }) => (
                <TabsTrigger key={id} value={id} className="cursor-pointer rounded-md px-2.5 font-medium max-sm:px-1 md:px-4">
                  <Icon className="size-3.5 max-[400px]:hidden" /> {label}
                </TabsTrigger>
              ))}
            </TabsList>
            <Button variant="outline" aria-label="Exporter (.txt)" title="Exporter le scénario au format texte"
              className="mr-8 cursor-pointer justify-self-end rounded-md max-sm:absolute max-sm:top-2 max-sm:right-2 max-sm:px-1.5" onClick={download}>
              <Download /><span className="max-lg:hidden">Exporter (.txt)</span>
            </Button>
          </header>
          {views.map(({ id }) => (
            <TabsContent key={id} value={id} className="flex min-h-0 min-w-0 flex-col [&[hidden]]:hidden">
              {view === id && (id === "pages" ? <Manuscript editor={editor} focus={focus} onLocate={onLocate} /> :
                <StoryBoard editor={editor} />)}
            </TabsContent>
          ))}
        </Tabs>
        <footer className="flex items-center gap-3 border-t px-4 py-2">
          <p className="truncate text-[11px] leading-relaxed text-muted-foreground">
            {view === "pages" ? "Les textes modifient les planches. Les notes et les noms restent dans le scénario." :
              view === "series" && series.shared ? "Trame privée · " + (series.dirty ? "Synchronisation en attente" :
                series.cloud ? "Partagée entre les chapitres" : "Partagée sur cet appareil uniquement") :
              "Les cartes et les fils restent dans le scénario. Ils n’apparaissent pas sur les planches."}
          </p>
          <DialogClose render={<Button className="ml-auto cursor-pointer rounded-md px-4" />}>Terminer</DialogClose>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
