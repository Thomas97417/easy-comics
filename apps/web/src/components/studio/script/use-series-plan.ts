import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useEffect, useEffectEvent, useMemo, useState, useSyncExternalStore } from "react";
import { parseSeries, readSeries, subscribeToSeries, writeSeries } from "@/lib/comic/story/local-series";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { comicActionMessage } from "@/lib/comic/errors";
import { emptyPlan, hasStoryContent, type PlanChange, type StoryPlan } from "@/lib/comic/story/plan";

type History = {
  key: string;
  revision: number;
  past: StoryPlan[];
  future: StoryPlan[];
  current: StoryPlan;
  saved: StoryPlan;
};

// Les changements de série ont leur propre historique, indépendant du brouillon du chapitre.
export function useSeriesPlan(editor: ComicEditor, opened: boolean, ownerId?: string) {
  const { isAuthenticated } = useConvexAuth();
  const projectId = isAuthenticated && ownerId === editor.cloud?.ownerId ? editor.cloud?.projectId : undefined;
  const project = useQuery(api.comicProjects.getMine, projectId ? { projectId } : "skip");
  const seriesId = project?.seriesId ?? project?.targetSeries ?? editor.comic.targetSeries;
  const series = useQuery(api.comicSeries.getMine, isAuthenticated && seriesId ? { seriesId } : "skip");
  const save = useMutation(api.comicSeries.saveStoryPlan);
  const [history, setHistory] = useState<History>();
  const [attached, setAttached] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const cloud = series?.plotRevision !== undefined;
  const localKey = series && ownerId ? ownerId + "/" + series._id : undefined;
  const raw = useSyncExternalStore(subscribeToSeries, () => readSeries(localKey), () => null);
  const local = useMemo(() => parseSeries(raw), [raw]);
  const key = localKey + (cloud ? "/cloud" : "/device");
  const remote = (cloud ? series?.plot : local?.plan) ?? emptyPlan;
  const revision = series?.plotRevision ?? local?.revision ?? 0;
  const shared = !!series && !!localKey;
  const pending = history?.key === key ? history : undefined;
  const dirty = !!pending && pending.current !== pending.saved;
  const conflict = !!pending && dirty && !saving && revision > pending.revision;
  const active = pending && (dirty || pending.revision >= revision || saving) ? pending : undefined;
  const initial = { key, revision, past: [], future: [], current: remote, saved: remote };
  const plan = shared ? active?.current ?? remote : seriesId ? emptyPlan : editor.comic.seriesPlot ?? emptyPlan;

  function change(update: PlanChange) {
    if (!seriesId) return editor.updatePlan("series", update);
    if (!shared) return;
    setHistory(prev => {
      const current = prev?.key === key && (prev.current !== prev.saved || prev.revision >= revision || saving) ? prev : initial;
      const next = update(current.current);
      return next === current.current ? current : {
        ...current, past: [...current.past.slice(-39), current.current], current: next, future: [],
      };
    });
  }

  // Seul un rattachement explicite peut amorcer une trame partagée. Ne jamais
  // réimporter la copie du fichier au gré des réouvertures du chapitre.
  useEffect(() => {
    if (!shared || series._id !== attached) return;
    setAttached(undefined);
    const source = editor.comic.seriesPlot;
    if (!source || !hasStoryContent(source)) return;
    if (hasStoryContent(plan) || dirty || (cloud && hasStoryContent(local?.plan))) {
      toast.info("La série possède déjà une trame. Celle du projet reste dans le fichier du chapitre.");
      return;
    }
    change(() => source);
  }, [attached, shared, series, editor.comic.seriesPlot, plan, dirty, cloud, local]);

  async function commit() {
    if (!active || saving || !dirty || !shared || conflict) return;
    const saved = active.current;
    setSaving(true);
    setError(undefined);
    try {
      const next = cloud ? await save({ seriesId: series._id, revision: active.revision, data: JSON.stringify(saved) })
        : writeSeries(localKey, active.revision, saved);
      setHistory(current => current?.key === key ? { ...current, saved, revision: next } : current);
    } catch (reason) {
      const message = !cloud && reason instanceof Error ? reason.message :
        comicActionMessage(reason, "Enregistrement de la série impossible. Réessayez depuis Scénario.");
      setError(message);
      toast.error(message);
    } finally { setSaving(false); }
  }
  const autosave = useEffectEvent(commit);
  useEffect(() => {
    if (!dirty || saving || error || conflict || !shared) return;
    const timer = window.setTimeout(() => void autosave(), opened && cloud ? 4000 : 0);
    return () => window.clearTimeout(timer);
  }, [plan, dirty, saving, error, conflict, shared, opened, cloud]);

  const undo = active?.past.at(-1);
  const redo = active?.future[0];
  return {
    plan, change, series, project, shared, seriesId, dirty, saving, commit, error, conflict, cloud, setAttached,
    importable: (cloud && local?.plan) || editor.comic.seriesPlot,
    chapter: project?.chapter ?? (series ? series.chapterCount + 1 : undefined),
    loading: (!!projectId && project === undefined) || (!!seriesId && isAuthenticated && series === undefined),
    reset: () => { setError(undefined); setHistory(undefined); },
    canUndo: shared ? !!undo : editor.canUndo,
    canRedo: shared ? !!redo : editor.canRedo,
    undo: shared ? () => {
      if (active && undo) setHistory({ ...active, current: undo, past: active.past.slice(0, -1), future: [active.current, ...active.future] });
    } : editor.undo,
    redo: shared ? () => {
      if (active && redo) setHistory({ ...active, current: redo, past: [...active.past, active.current], future: active.future.slice(1) });
    } : editor.redo,
  };
}
