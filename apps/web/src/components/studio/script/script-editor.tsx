import { Download } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import { downloadBlob } from "@/lib/comic/export";
import { scriptText } from "@/lib/comic/script";
import { planText } from "@/lib/comic/story/plan";
import { StoryBoard } from "./board/story-board";
import { ChapterNavigation, ChapterTitle } from "./chapter-navigation";
import { Manuscript } from "./manuscript";
import { ReferenceTab } from "./reference-tab";
import type { Locate } from "./script-page";
import { ScriptTabs, views } from "./script-tabs";
import { ScriptNotice } from "./script-window";
import { SeriesAttachment } from "./series-attachment";
import { SeriesBoard } from "./series-guide/series-board";
import { useStory } from "./story-studio";
import { ChapterJump, useChapterNavigation } from "./use-chapter-navigation";

export function ScriptEditor({ editor, save, onLocate, onClose, onReturnToChat }: {
  editor: ComicEditor;
  save: StudioSave;
  onLocate: Locate;
  onClose: () => void;
  onReturnToChat?: () => void;
}) {
  const { comic } = editor;
  const { view, finish, show, series, targets, focus } = useStory();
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
    if (fromChat && onReturnToChat) onReturnToChat();
    else onClose();
  }
  const navigation = useChapterNavigation(commitField, close);

  function download() {
    const text = view === "series" ? title + "\n\n" + planText(series.plan) : scriptText(comic);
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    downloadBlob(blob, title + " – Scénario", "txt");
  }

  return (
    <div ref={body} role="dialog" aria-label="Trame" className="flex min-h-0 min-w-0 flex-col overflow-hidden text-xs/relaxed"
      onKeyDown={event => {
        if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing ||
          !event.currentTarget.contains(event.target as Node)) return;
        event.preventDefault();
        close();
      }}>
      <Tabs value={view} onValueChange={value => {
        const tab = views.find(t => t.id === value);
        if (tab && tab.id !== view) { commitField(); show(tab.id); }
      }} className="min-h-0 flex-1 gap-0">
        <header className="flex shrink-0 flex-col-reverse border-b px-2 @min-[840px]/script:flex-row @min-[840px]/script:items-center @min-[840px]/script:gap-4 @min-[840px]/script:px-4">
          <ScriptTabs />
          <div className="@container/chapterbar flex min-w-0 flex-1 items-center justify-end gap-2 pt-2 @min-[840px]/script:gap-3 @min-[840px]/script:pt-0">
            {navigation ? <ChapterNavigation editor={editor} navigation={navigation} /> :
              <ChapterTitle number={targets.loading ? undefined : targets.current} title={comic.title} />}
            {view !== "references" && <>
              <SeriesAttachment editor={editor} save={save} />
              <Button variant="outline" size="lg" aria-label="Exporter (.txt)" title="Exporter le scénario au format texte (.txt)"
                className="rounded-lg @max-[456px]/chapterbar:w-9 @max-[456px]/chapterbar:px-0" onClick={download}>
                <Download /><span className="@max-[456px]/chapterbar:hidden">Exporter</span>
              </Button>
            </>}
          </div>
        </header>
        {views.map(({ id }) => (
          <TabsContent key={id} value={id} className="flex min-h-0 min-w-0 flex-col [&[hidden]]:hidden">
            {view === id && (id === "references" ? <ReferenceTab /> :
              id === "pages" ? <Manuscript editor={editor} focus={focus} onLocate={onLocate} /> :
              <ChapterJump value={navigation?.series ? navigation.jump : undefined}>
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
        <Button type="button" className="ml-auto cursor-pointer rounded-md px-4" onClick={close}>
          {fromChat ? "Retour à la conversation" : "Terminer"}
        </Button>
      </footer>
    </div>
  );
}
