import { createContext, useContext, useLayoutEffect } from "react";
import type { ComicProject } from "@/hooks/use-comic-project";
import { draftValue } from "@/hooks/use-draft-value";
import type { Comic } from "@/lib/comic/model";
import { projectKey } from "@/lib/comic/studio-session";

// Les fichiers des autres chapitres ne sont pas téléchargés pour afficher la série.
// Ne partager que les liens utiles des projets déjà ouverts dans cet atelier.
export function linkedScenes({ pages, plot }: Comic) {
  const links = new Map<string, boolean>();
  if (!plot?.beats.length) return links;
  const ids = new Set(pages.map(page => page.id));
  for (const beat of plot.beats) {
    if (beat.seriesBeatId) links.set(beat.seriesBeatId, !!beat.pageId && ids.has(beat.pageId));
  }
  return links;
}

export function openScenes() {
  return draftValue<Map<string, ReturnType<typeof linkedScenes>>>();
}

export const OpenScenes = createContext<ReturnType<typeof openScenes> | undefined>(undefined);

export function useReportScenes({ comic, cloud, ready, draftKey }: ComicProject) {
  const store = useContext(OpenScenes);
  const id = projectKey({ projet: cloud?.projectId, brouillon: draftKey });
  useLayoutEffect(() => {
    if (!store || !ready) return;
    const previous = store.getSnapshot()?.get(id);
    const links = linkedScenes(comic);
    if (previous?.size === links.size && [...links].every(([key, value]) => previous.get(key) === value)) return;
    store.onChange(new Map(store.getSnapshot()).set(id, links));
  }, [store, id, ready, comic.plot, comic.pages]);
  useLayoutEffect(() => {
    if (!store || !ready) return;
    return () => {
      const next = new Map(store.getSnapshot());
      next.delete(id);
      store.onChange(next);
    };
  }, [store, id, ready]);
}
