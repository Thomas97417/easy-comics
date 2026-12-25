import { Download, Library, MessagesSquare, Workflow } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import { downloadBlob } from "@/lib/comic/export";
import { scriptText } from "@/lib/comic/script";
import { planText } from "@/lib/comic/story/plan";
import { StoryBoard } from "./board/story-board";
import { ChapterNavigation } from "./chapter-navigation";
import { Manuscript } from "./manuscript";
import type { Locate } from "./script-page";
import { ScriptHeading, ScriptWindow } from "./script-window";
import { SeriesAttachment } from "./series-attachment";
import { useStory } from "./story-studio";
import { ChapterJump, useChapterNavigation } from "./use-chapter-navigation";

const views = [
  { id: "series", label: "Série", Icon: Library },
  { id: "chapter", label: "Chapitre", Icon: Workflow },
  { id: "pages", label: "Pages et dialogues", Icon: MessagesSquare },
] as const;

export function ScriptEditor({ editor, save, onLocate, onClose }: {
  editor: ComicEditor;
  save: StudioSave;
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
  const navigation = useChapterNavigation(commitField, onClose);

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
      <ScriptWindow ref={body} onKeyDown={event => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) commitField();
      }}>
        <Tabs value={view} onValueChange={value => {
          const tab = views.find(t => t.id === value);
          if (tab && tab.id !== view) show(tab.id);
        }} className="min-h-0 flex-1 gap-0">
          <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-3">
            <ScriptHeading title={title} />
            <TabsList aria-label="Vues du scénario" className="rounded-lg max-md:order-last max-md:col-span-2 max-md:w-full">
              {views.map(({ id, label, Icon }) => id === "chapter" && navigation ?
                <ChapterNavigation key={id} editor={editor} navigation={navigation} /> : (
                <TabsTrigger key={id} value={id} aria-label={label}
                  className="cursor-pointer rounded-md px-2.5 font-medium max-sm:px-1 lg:px-4">
                  <Icon className="size-3.5 max-[440px]:hidden" />
                  {id === "pages" && navigation ?
                    <><span className="sm:hidden">Dialogues</span><span className="max-sm:hidden">{label}</span></> : label}
                </TabsTrigger>
              ))}
            </TabsList>
            <div className="mr-8 flex items-center justify-self-end gap-2">
              <SeriesAttachment editor={editor} save={save} />
              <Button variant="outline" aria-label="Exporter (.txt)" title="Exporter le scénario au format texte"
                className="cursor-pointer rounded-md max-sm:px-1.5" onClick={download}>
                <Download /><span className={navigation ? "max-lg:hidden" : "max-xl:hidden"}>Exporter (.txt)</span>
              </Button>
            </div>
          </header>
          {views.map(({ id }) => (
            <TabsContent key={id} value={id} className="flex min-h-0 min-w-0 flex-col [&[hidden]]:hidden">
              {view === id && (id === "pages" ? <Manuscript editor={editor} focus={focus} onLocate={onLocate} /> :
                <ChapterJump value={navigation?.jump}><StoryBoard editor={editor} /></ChapterJump>)}
            </TabsContent>
          ))}
        </Tabs>
        <footer className="flex items-center gap-3 border-t px-4 py-2">
          <p className="truncate text-[11px] leading-relaxed text-muted-foreground">
            {navigation?.busy ? "Changement de chapitre…" :
              view === "pages" ? "Les textes modifient les planches. Les notes et les noms restent dans le scénario." :
              view === "series" && series.shared ? "Trame privée · " + (series.dirty ? "Synchronisation en attente" :
                series.cloud ? "Partagée entre les chapitres" : "Partagée sur cet appareil uniquement") :
              "Les cartes et les fils restent dans le scénario. Ils n’apparaissent pas sur les planches."}
          </p>
          <DialogClose render={<Button className="ml-auto cursor-pointer rounded-md px-4" />}>Terminer</DialogClose>
        </footer>
      </ScriptWindow>
    </Dialog>
  );
}
