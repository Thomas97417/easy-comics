import { useContext } from "react";
import { useDraftValue } from "@/hooks/use-draft-value";
import type { Comic } from "@/lib/comic/model";
import { projectKey } from "@/lib/comic/studio-session";
import type { Beat } from "@/lib/comic/story/plan";
import { linkedScenes, OpenScenes } from "../../projects/open-scenes";
import type { useStory } from "../story-studio";

export function useSceneProgress(comic: Comic, author: ReturnType<typeof useStory>) {
  const store = useContext(OpenScenes);
  const series = author.view === "series";
  const opened = useDraftValue(series ? store : undefined);
  const current = linkedScenes(comic);
  const lists = author.chapterLists;
  const chapters = new Map(lists?.chapters.results.map(item => [item.chapter, projectKey({ projet: item.projectId })]));
  if (author.series.series && lists?.combined.length === 1 && lists.drafts.status === "Exhausted" && lists.local !== null) {
    const draft = lists.combined[0];
    chapters.set(author.series.series.chapterCount + 1, projectKey({ projet: draft.projectId, brouillon: draft.draftKey }));
  }
  const placed = comic.webtoon ? "Séquence associée" : "Page associée";
  return (beat: Beat) => {
    if (!series) return comic.pages.some(page => page.id === beat.pageId) ? placed : "Scène créée";
    const other = author.series.shared && beat.chapter !== author.series.chapter ? beat.chapter : undefined;
    const links = other ? opened?.get(chapters.get(other) ?? "") : current;
    // Une liste de chapitres sans le contenu du projet ne prouve pas qu’il reste à écrire.
    if (!links) return;
    return !links.has(beat.id) ? "À développer" : links.get(beat.id) ? placed : "Scène créée";
  };
}
