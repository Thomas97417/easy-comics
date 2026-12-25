import { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import { maxBeats } from "@my-better-t-app/backend/story-plan";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { toast } from "@/components/ui/toast";
import { chapterPlan, nextBeat, type Beat, type Scope } from "@/lib/comic/story/plan";
import type { Camera, Size } from "@/lib/comic/story/canvas";
import { ProjectTabContext } from "../projects/project-tab";
import { useStudioChapterLists } from "../projects/use-studio-chapter-lists";
import { useSeriesPlan } from "./use-series-plan";

export type StoryView = Scope | "pages";

export function useStoryStudio(editor: ComicEditor, opened: boolean, openScript: () => void, openAgent: (pageId?: string) => void) {
  const tab = useContext(ProjectTabContext);
  const series = useSeriesPlan(editor, opened, tab?.ownerId);
  const chapterLists = useStudioChapterLists(series.series?._id, editor.draftKey, tab?.ownerId);
  const [view, setView] = useState<StoryView>("chapter");
  const cameras = useRef<Partial<Record<Scope, { camera: Camera; size: Size }>>>({});
  const [focusIds, setFocusIds] = useState<ReadonlySet<string>>(() => new Set());
  const focus = focusIds.size === 1 ? focusIds.values().next().value : undefined;
  const [prompt, setPrompt] = useState<{ draftKey: string; text: string }>();
  const chapter = chapterPlan(editor.comic);

  function show(next: StoryView, id?: string) {
    setView(next);
    setFocusIds(new Set(id ? [id] : []));
  }

  // Le projet peut être téléchargé ou déjà ouvert. Attendre la restauration de son brouillon.
  const request = tab?.script;
  useLayoutEffect(() => {
    if (!request || !editor.ready) return;
    show(request.view);
    openScript();
    request.complete();
  }, [request, editor.ready]);

  function collect(text: string) {
    if (chapter.beats.length >= maxBeats) return toast.error("La carte du chapitre est pleine.");
    const beat = nextBeat(chapter, undefined, { title: "Piste de l’agent", body: text.slice(0, 6000) });
    editor.updatePlan("chapter", plan => ({ ...plan, beats: [...plan.beats, beat] }));
    show("chapter", beat.id);
    openScript();
  }

  function develop(idea: Beat) {
    const linked = chapter.beats.find(b => b.seriesBeatId === idea.id);
    if (linked) return show("chapter", linked.id);
    if (chapter.beats.length >= maxBeats) return toast.error("La carte du chapitre est pleine.");
    const { title, body, character, type } = idea;
    const beat = nextBeat(chapter, undefined, { title, body, character, type, seriesBeatId: idea.id });
    editor.updatePlan("chapter", plan => ({ ...plan, beats: [...plan.beats, beat] }));
    show("chapter", beat.id);
  }

  function ask(text: string, pageId?: string) {
    setPrompt({ draftKey: editor.draftKey, text });
    openAgent(pageId);
  }

  return { series, chapterLists, chapter, view, show, cameras, focus, focusIds, setFocusIds, collect, develop, ask,
    prompt: prompt?.draftKey === editor.draftKey ? prompt : undefined,
    clearPrompt: () => setPrompt(undefined),
  };
}

export const StoryStudio = createContext<ReturnType<typeof useStoryStudio> | null>(null);

export function useStory() {
  const studio = useContext(StoryStudio);
  if (!studio) throw new Error("Éditeur de scénario indisponible.");
  return studio;
}
