import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { maxBeats } from "@my-better-t-app/backend/story-plan";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { draftValue } from "@/hooks/use-draft-value";
import { toast } from "@/components/ui/toast";
import { chapterPlan, nextBeat, type Beat, type Scope } from "@/lib/comic/story/plan";
import type { Camera, Size } from "@/lib/comic/story/canvas";
import type { ReferencePreview } from "../agent/reference-preview";
import type { Card } from "../agent/types";
import type { NarrativeEntry } from "@/lib/comic/agent/narrative";
import { ProjectTabContext } from "../projects/project-tab";
import { useStudioChapterLists } from "../projects/use-studio-chapter-lists";
import { useSeriesPlan } from "./use-series-plan";
import type { GuideDraft } from "./series-guide/use-guide";

export type StoryView = Scope | "pages" | "references";

export function useStoryStudio(editor: ComicEditor, opened: boolean, openScript: () => void, openAgent: (pageId?: string) => void) {
  const tab = useContext(ProjectTabContext);
  const series = useSeriesPlan(editor, opened, tab?.ownerId);
  const chapterLists = useStudioChapterLists(series.series?._id, editor.draftKey, tab?.ownerId);
  const [writingView, setWritingView] = useState<Scope | "pages">("chapter");
  const [referencesOpen, setReferencesOpen] = useState(false);
  const [seriesSection, setSeriesSection] = useState<Card["kind"] | "closed">();
  const [summaries, setSummaries] = useState<{ entry?: NarrativeEntry }>();
  const view: StoryView = referencesOpen ? "references" : writingView;
  const preview = useMemo(() => draftValue<ReferencePreview>(), [editor.draftKey]);
  const guideDraft = useMemo(() => draftValue<GuideDraft>(), [editor.draftKey, tab?.ownerId]);
  const cameras = useRef<Partial<Record<Scope, { camera: Camera; size: Size }>>>({});
  const [focusIds, setFocusIds] = useState<ReadonlySet<string>>(() => new Set());
  const focus = focusIds.size === 1 ? focusIds.values().next().value : undefined;
  const [prompt, setPrompt] = useState<{ draftKey: string; text: string }>();
  const chapter = chapterPlan(editor.comic);

  function show(next: StoryView, id?: string) {
    setSeriesSection(undefined);
    setSummaries(undefined);
    setReferencesOpen(next === "references");
    if (next === "references") return;
    setWritingView(next);
    setFocusIds(new Set(id ? [id] : []));
  }

  function openSection(kind: Card["kind"] | "closed") {
    if (view !== "series") show("series");
    setSeriesSection(kind);
  }

  function openSummaries(entry?: NarrativeEntry) {
    if (view !== "pages") show("pages", entry?.page.id);
    setSummaries({ entry });
  }

  function openReferences(section?: Card["kind"]) {
    show("references");
    setSeriesSection(section);
    if (!opened) openScript();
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
    writingView, openReferences, openAgent, openSection, seriesSection, guideDraft,
    openSummaries, summaries, closeSummaries: () => setSummaries(undefined),
    references: opened && (view === "references" || view === "series" || summaries) ? preview : undefined,
    prompt: prompt?.draftKey === editor.draftKey ? prompt : undefined,
    clearPrompt: () => setPrompt(undefined),
  };
}

export const StoryStudio = createContext<ReturnType<typeof useStoryStudio> | null>(null);

export function useStory() {
  const studio = useContext(StoryStudio);
  if (!studio) throw new Error("Éditeur de trame indisponible.");
  return studio;
}
