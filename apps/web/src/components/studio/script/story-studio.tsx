import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { maxBeats } from "@my-better-t-app/backend/story-plan";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { draftValue } from "@/hooks/use-draft-value";
import { toast } from "@/components/ui/toast";
import { changePlan, chapterPlan, nextBeat, patchBeat, type Beat, type Scope, type StoryPlan } from "@/lib/comic/story/plan";
import type { Camera, Size } from "@/lib/comic/story/canvas";
import { appendChapter } from "@/lib/comic/story/chapter-target";
import type { ReferencePreview } from "../agent/reference-preview";
import { ProjectTabContext } from "../projects/project-tab";
import { useStudioChapterLists } from "../projects/use-studio-chapter-lists";
import { useSeriesPlan } from "./use-series-plan";
import { useChapterTargets } from "./use-chapter-targets";
import { useStoryViews } from "./use-story-views";
import type { GuideDraft } from "./series-guide/use-guide";

export type { StoryView } from "./use-story-views";

export function useStoryStudio(editor: ComicEditor, opened: boolean, openScript: () => void, openAgent: (pageId?: string) => void) {
  const tab = useContext(ProjectTabContext);
  const sync = useSeriesPlan(editor, opened, tab?.ownerId);
  const lists = useStudioChapterLists(sync.series?._id, editor.draftKey, tab?.ownerId);
  const targets = useChapterTargets(editor, sync, lists);
  const numbers = useMemo(() => new Map(targets.numbers?.map(m => [m.draftKey, m.number])), [targets.numbers]);
  const chapterLists = lists && { ...lists, numbers };
  const series = targets.linked ? { ...sync, chapter: targets.current } : sync;
  const views = useStoryViews(opened, openScript);
  const { show } = views;
  const preview = useMemo(() => draftValue<ReferencePreview>(), [editor.draftKey]);
  const guideDraft = useMemo(() => draftValue<GuideDraft>(), [editor.draftKey, tab?.ownerId]);
  const cameras = useRef<Partial<Record<Scope, { camera: Camera; size: Size }>>>({});
  const [prompt, setPrompt] = useState<{ draftKey: string; text: string }>();
  const chapter = chapterPlan(editor.comic);

  // Le projet peut être téléchargé ou déjà ouvert. Attendre la restauration de son brouillon.
  const request = tab?.script;
  const handled = useRef<typeof request>(undefined);
  useLayoutEffect(() => {
    if (!request || !editor.ready || handled.current === request) return;
    const { idea, chapter: target } = request;
    if ((idea || target) && series.loading) return;
    if (target && !targets.ready) return;
    handled.current = request;
    if (request.view === "scenario") views.openScenario();
    else show(request.view);
    if (target) {
      if (target.seriesId !== series.seriesId || target.number !== targets.current ||
          (target.draftKey && target.draftKey !== editor.draftKey)) {
        toast.error("Le chapitre cible a changé. Aucune carte ajoutée.");
      } else if (target.addition) {
        try {
          const next = appendChapter(chapter, target.addition, series.plan, target.number);
          if (next !== chapter) editor.updatePlan("chapter", () => next);
          show("chapter", target.addition.beats[0]?.id);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Vérifie la trame du chapitre.");
        }
      }
    }
    if (idea) {
      const beat = series.plan.beats.find(item => item.id === idea.id);
      if (beat && series.seriesId === idea.seriesId && series.chapter === idea.chapter && beat.chapter === idea.chapter) {
        develop(beat);
      } else toast.error("La carte ou son chapitre a changé. Vérifie le chapitre prévu dans Série.");
    }
    openScript();
    request.complete();
  }, [request, editor.ready, series.loading, targets.ready]);

  function collect(text: string) {
    if (chapter.beats.length >= maxBeats) return toast.error("La carte du chapitre est pleine.");
    const beat = nextBeat(chapter, undefined, { title: "Piste de l’agent", body: text.slice(0, 6000) });
    editor.updatePlan("chapter", plan => ({ ...plan, beats: [...plan.beats, beat] }));
    show("chapter", beat.id);
    openScript();
  }

  function develop(idea: Beat) {
    if (series.shared && idea.chapter && idea.chapter !== series.chapter) {
      return toast.error(`Cette carte est prévue pour le chapitre ${idea.chapter}.`);
    }
    const linked = chapter.beats.find(b => b.seriesBeatId === idea.id);
    if (linked) return show("chapter", linked.id);
    if (chapter.beats.length >= maxBeats) return toast.error("La carte du chapitre est pleine.");
    if (series.shared && series.chapter && series.chapter <= 9999 && !idea.chapter) {
      series.change(plan => patchBeat(plan, idea.id, { chapter: series.chapter }));
    }
    const { title, body, character, type } = idea;
    const beat = nextBeat(chapter, undefined, { title, body, character, type, seriesBeatId: idea.id });
    editor.updatePlan("chapter", plan => ({ ...plan, beats: [...plan.beats, beat] }));
    show("chapter", beat.id);
  }

  function ask(text: string, pageId?: string) {
    setPrompt({ draftKey: editor.draftKey, text });
    openAgent(pageId);
  }

  function openBoard(scope: Scope, id?: string) {
    const plan = scope === "series" ? series.plan : chapter;
    show(scope, plan.beats.some(b => b.id === id) ? id : undefined);
    if (!opened) openScript();
  }

  function applyPlans(plans: Partial<Record<Scope, StoryPlan>>) {
    const { chapter, series: story } = plans;
    // Dans un projet sans série partagée, un seul Annuler rétablit les deux trames.
    if (chapter && story && !series.seriesId) {
      const base = editor.comic;
      editor.change(current => current === base
        ? changePlan(changePlan(current, "chapter", () => chapter), "series", () => story)
        : current);
      return;
    }
    if (chapter) editor.updatePlan("chapter", () => chapter);
    if (story) series.change(() => story);
  }

  return { ...views, series, chapterLists, chapter, targets, comic: editor.comic, cameras, collect, develop, ask, openAgent, guideDraft,
    openBoard, applyPlans,
    references: opened ? preview : undefined,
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
