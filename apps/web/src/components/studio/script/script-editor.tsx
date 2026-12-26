import { Download } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import { downloadBlob } from "@/lib/comic/export";
import { scriptText } from "@/lib/comic/script";
import { planText } from "@/lib/comic/story/plan";
import { StoryBoard } from "./board/story-board";
import { Manuscript } from "./manuscript";
import { ReferenceTab } from "./reference-tab";
import type { Locate } from "./script-page";
import { ScriptTabs, views } from "./script-tabs";
import { ScriptHeading, ScriptNotice, ScriptWindow } from "./script-window";
import { SeriesAttachment } from "./series-attachment";
import { SeriesBoard } from "./series-guide/series-board";
import { useStory } from "./story-studio";
import { ChapterJump, useChapterNavigation } from "./use-chapter-navigation";

export function ScriptEditor({ editor, save, onLocate, onClose }: {
  editor: ComicEditor;
  save: StudioSave;
  onLocate: Locate;
  onClose: () => void;
}) {
  const { comic } = editor;
  const { view, finish, show, series, focus } = useStory();
  const [fromChat] = useState(view === "references");
  const body = useRef<HTMLDivElement>(null);
  const title = view === "series" ? series.series?.title ?? "Série · " + comic.title : comic.title;
  function commitField() {
    const field = document.activeElement;
    if (field instanceof HTMLElement && body.current?.contains(field) && field.matches("input, textarea, [contenteditable]")) field.blur();
  }
  function close() {
    commitField();
    finish();
    onClose();
  }
  const navigation = useChapterNavigation(commitField, close);

  function download() {
    const text = view === "series" ? title + "\n\n" + planText(series.plan) : scriptText(comic);
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    downloadBlob(blob, title + " – Scénario", "txt");
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) close(); }}>
      <ScriptWindow ref={body} initialFocus={fromChat} onKeyDown={event => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) commitField();
      }}>
        <Tabs value={view} onValueChange={value => {
          const tab = views.find(t => t.id === value);
          if (tab && tab.id !== view) { commitField(); show(tab.id); }
        }} className="min-h-0 flex-1 gap-0">
          <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b px-2 py-2.5 sm:px-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-3">
            <ScriptHeading title={title} />
            <ScriptTabs editor={editor} navigation={navigation} />
            <div className="mr-8 flex items-center justify-self-end gap-2">
              {view !== "references" && <>
                <SeriesAttachment editor={editor} save={save} />
                <Button variant="outline" aria-label="Exporter (.txt)" title="Exporter le scénario au format texte"
                  className="cursor-pointer rounded-md max-sm:px-1.5" onClick={download}>
                  <Download /><span className="max-xl:hidden">Exporter (.txt)</span>
                </Button>
              </>}
            </div>
          </header>
          {views.map(({ id }) => (
            <TabsContent key={id} value={id} className="flex min-h-0 min-w-0 flex-col [&[hidden]]:hidden">
              {view === id && (id === "references" ? <ReferenceTab /> :
                id === "pages" ? <Manuscript editor={editor} focus={focus} onLocate={onLocate} /> :
                <ChapterJump value={navigation?.jump}>
                  {id === "series" ? <SeriesBoard><StoryBoard editor={editor} /></SeriesBoard> : <StoryBoard editor={editor} />}
                </ChapterJump>)}
            </TabsContent>
          ))}
        </Tabs>
        <footer className="flex items-center gap-3 border-t px-4 py-2">
          <ScriptNotice>
            {navigation?.busy ? "Changement de chapitre…" :
              view === "references" ? "Les choix s’appliquent à la conversation en cours. Aucun message n’est envoyé ici." :
              view === "pages" ? "Les textes modifient les planches. Les notes et les noms restent dans la trame." :
              view === "series" && series.shared ? "Intrigue de la série · " + (series.dirty ? "Synchronisation en attente" :
                series.cloud ? "Commune à tous les chapitres" : "Partagée sur cet appareil uniquement") :
              "Les cartes et les fils n’apparaissent pas sur les planches."}
          </ScriptNotice>
          <DialogClose render={<Button className="ml-auto cursor-pointer rounded-md px-4" />}>
            {fromChat ? "Retour à la conversation" : "Terminer"}
          </DialogClose>
        </footer>
      </ScriptWindow>
    </Dialog>
  );
}
