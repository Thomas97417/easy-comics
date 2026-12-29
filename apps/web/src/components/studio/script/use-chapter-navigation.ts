import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "@/components/ui/toast";
import { draftSearch } from "@/lib/comic/project-groups";
import { linkedChapters } from "@/lib/comic/story/chapter-drafts";
import { ProjectGroups } from "../projects/project-navigation";
import { ProjectTabContext, type ScriptDestination, type StudioSearch } from "../projects/project-tab";
import { useStory } from "./story-studio";

export const ChapterJump = createContext<((number: number, ideaId?: string) => void) | undefined>(undefined);
type Idea = ScriptDestination["idea"];

export function useChapterNavigation(commitField: () => void, close: () => void) {
  const tab = useContext(ProjectTabContext);
  const groups = useContext(ProjectGroups);
  const { view, show, develop, series: sync, chapterLists: lists, targets } = useStory();
  const { series, project } = sync;
  const [menu, setMenu] = useState<{ idea?: Idea }>();
  const [requested, request] = useState<{ chapter: number; idea?: Idea }>();
  const [target, setTarget] = useState<{ search: StudioSearch; idea?: Idea }>();
  const { current: number, family } = targets;
  const local = useMemo(() => family && groups ? linkedChapters(family, groups) : [], [family, groups]);
  const previous = lists?.chapters.results.filter(item => item.chapter < number).at(-1);
  const next = lists?.chapters.results.find(item => item.chapter > number);
  const chaptersReady = lists?.chapters.status === "Exhausted";
  const draftsReady = lists?.drafts.status === "Exhausted";
  const upcoming = (series?.chapterCount ?? 0) + 1;
  const drafts = lists?.combined.map(item => ({
    item, number: lists.numbers.get(item.draftKey ?? "") ?? upcoming,
  })).sort((a, b) => a.number - b.number) ?? [];

  function setOpen(open: boolean) {
    setMenu(open ? {} : undefined);
  }
  function jump(chapter: number, id?: string) {
    commitField();
    request({ chapter, idea: id && series ? { seriesId: series._id, chapter, id } : undefined });
  }
  function choose(search: StudioSearch, idea = menu?.idea) {
    commitField();
    setOpen(false);
    setTarget({ search, idea });
  }
  function current() {
    commitField();
    setOpen(false);
    if (view === "series" || view === "references") show("chapter");
  }

  // Les chapitres sont paginés par numéro croissant. Charger jusqu’au voisin ou à la carte demandée.
  useEffect(() => {
    if (!lists || !series) return;
    const { chapters } = lists;
    const last = chapters.results.at(-1)?.chapter ?? 0;
    if (chapters.status === "CanLoadMore" && last <= Math.max(number, (requested?.chapter ?? 0) - 1)) chapters.loadMore();
    if (requested === undefined) return;
    const { chapter, idea } = requested;
    if (chapter === number) {
      request(undefined);
      if (idea) {
        const beat = sync.plan.beats.find(b => b.id === idea.id);
        if (beat) develop(beat);
        return;
      }
      current();
      return;
    }
    const item = chapters.results.find(item => item.chapter === chapter);
    if (!item && !chaptersReady && last < chapter) return;
    request(undefined);
    if (item) return choose({ projet: item.projectId }, idea);
    const matches = drafts.filter(d => d.number === chapter);
    if (chapter === upcoming || matches.length) {
      // Plusieurs brouillons peuvent prétendre au prochain numéro.
      if (matches.length === 1 && draftsReady && lists.local !== null) return choose(draftSearch(matches[0].item, series), idea);
      setMenu({ idea });
      return;
    }
    toast.info(`Le chapitre ${chapter} n’est pas encore disponible.`);
  }, [lists, series, number, requested, chaptersReady, draftsReady]);

  // L’onglet sortant suspend ses effets. Terminer l’écriture de la trame partagée avant de le quitter.
  useEffect(() => {
    if (!target || !tab || sync.saving) return;
    if (sync.conflict || (sync.error && sync.dirty)) {
      setTarget(undefined);
      show("series");
      return;
    }
    if (sync.dirty) {
      void sync.commit();
      return;
    }
    setTarget(undefined);
    close();
    tab.openProject(target.search, { view: !target.idea && view === "pages" ? "pages" : "chapter", idea: target.idea });
  }, [target, tab, sync, view, close]);

  if (!tab) return;
  const controls = { number, project, current, open: !!menu, setOpen, busy: !!target || requested !== undefined };
  if (!series || !sync.shared) {
    const index = local.findIndex(item => item.number === number);
    if (index < 0 || local.length < 2) return;
    return {
      ...controls, series: undefined, local, previous: local[index - 1]?.number, next: local[index + 1]?.number,
      jump(chapter: number) {
        if (chapter === number) return current();
        const item = local.find(item => item.number === chapter);
        if (item) choose(item.search);
      },
    };
  }
  const preceding = drafts.filter(d => d.number >= upcoming && d.number < number).at(-1)?.number;
  const following = next?.chapter ?? (chaptersReady ? drafts.find(d => d.number > number)?.number : undefined);
  return {
    ...controls, series, lists, choose, draftsOnly: !!menu?.idea, jump,
    previous: preceding ?? (chaptersReady || next || lists?.chapters.results.at(-1)?.chapter === number ? previous?.chapter : undefined),
    next: following,
  };
}
