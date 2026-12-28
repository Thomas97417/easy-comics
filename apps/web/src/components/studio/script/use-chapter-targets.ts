import { useContext, useEffect, useState } from "react";
import type { ChapterDestination } from "@my-better-t-app/backend/agent/story-edits";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { currentDraftKey, findLocalDraft, watchDraftWrites } from "@/lib/comic/storage";
import { createChapterDraft, readChapterLinks, type ChapterLink } from "@/lib/comic/story/chapter-drafts";
import { choiceKey, resolveChapter, type ChapterRoute } from "@/lib/comic/story/chapter-target";
import type { StoryPlan } from "@/lib/comic/story/plan";
import { ProjectTabContext, type ScriptDestination, type StudioSearch } from "../projects/project-tab";
import type { StudioChapterLists } from "../projects/use-studio-chapter-lists";
import type { useSeriesPlan } from "./use-series-plan";

type Series = ReturnType<typeof useSeriesPlan>;
type Pending = { search: StudioSearch; script: ScriptDestination };

export function useChapterTargets(editor: ComicEditor, sync: Series, lists?: StudioChapterLists) {
  const tab = useContext(ProjectTabContext);
  const ownerId = tab?.ownerId;
  const { series, seriesId, project } = sync;
  const { draftKey, comic } = editor;
  const key = JSON.stringify([ownerId, seriesId, draftKey]);
  const [local, setLocal] = useState<{ key: string; links: ChapterLink[] | null }>();
  const [pending, setPending] = useState<Pending>();
  const links = local?.key === key ? local.links : undefined;
  useEffect(() => {
    if (!ownerId || !editor.ready || sync.loading) return;
    let version = 0;
    async function refresh(ownerId: string) {
      const current = ++version;
      const links = await readChapterLinks({ ownerId, seriesId, draftKey }).catch(() => null);
      if (current === version) setLocal({ key, links });
    }
    void refresh(ownerId);
    const stop = watchDraftWrites(write => {
      if (write.draftKey !== draftKey && write.seriesId === seriesId) void refresh(ownerId);
    });
    return () => { version++; stop(); };
  }, [key, ownerId, draftKey, seriesId, editor.ready, sync.loading]);

  const linked = links?.find(link => link.draftKey === draftKey);
  const current = project?.chapter ?? linked?.number ?? sync.chapter ?? 1;
  const published = series?.chapterCount ?? 0;
  const drafts = new Set(links?.map(link => link.number));
  if (!project?.chapter) drafts.add(current);
  if (lists?.combined.some(d => !links?.some(link => link.draftKey === d.draftKey))) drafts.add(published + 1);
  const directory = {
    published, drafts: [...drafts].filter(n => n > published && n <= 9999).slice(0, 200),
    complete: !!links && drafts.size <= 200 && (!seriesId || lists?.drafts.status === "Exhausted" && lists.local !== null),
  };

  function route(destination: ChapterDestination, selected?: string): ChapterRoute {
    if (!tab || !ownerId || links === null || (seriesId && lists?.local === null))
      return { issue: "Brouillons locaux indisponibles sur cet appareil." };
    if (!links || sync.loading || (seriesId && (!series || !lists ||
        (destination.number <= published ? lists.chapters.status : lists.drafts.status) !== "Exhausted")))
      return { issue: "Vérification des chapitres…" };
    return resolveChapter({ links, draftKey, current, series: series ?? undefined,
      published: lists?.chapters.results, drafts: lists?.combined }, destination, selected);
  }

  async function prepare(destination: ChapterDestination, selected: string | undefined, addition: StoryPlan,
    seriesPlan: StoryPlan, reopen = false) {
    const { issue, choice, create } = route(destination, selected);
    if (!choice || issue || !ownerId) throw new Error(issue ?? "Chapitre indisponible.");
    if (create && reopen) throw new Error("Brouillon introuvable sur cet appareil.");
    const { search, draftKey: target } = choice;
    if (target === draftKey || (search.projet && search.projet === editor.cloud?.projectId))
      throw new Error("Ce chapitre est déjà ouvert.");
    if (!search.projet && !create && target) {
      const stored = await findLocalDraft(target);
      if (!stored || stored.draft.comic.targetSeries !== seriesId)
        throw new Error("Ce brouillon a été déplacé ou supprimé.");
      if (stored.draft.cloud) {
        if (stored.draft.cloud.ownerId !== ownerId) throw new Error("Ce brouillon appartient à un autre compte.");
        search.projet = stored.draft.cloud.projectId;
        search.brouillon = undefined;
      } else if (stored.storageKey === currentDraftKey) search.brouillon = undefined;
    }
    const source = { number: current, draftKey, title: comic.title, projectId: editor.cloud?.projectId };
    const open = async () => {
      if (create) {
        await createChapterDraft({ ownerId, seriesId, draftKey }, source, comic, destination, addition, seriesPlan);
        search.webtoon = comic.webtoon;
      }
      const changes = addition.beats.length || addition.summary || addition.threads.length > 1;
      setPending({ search, script: { view: "chapter", chapter: {
        number: destination.number, draftKey: target, seriesId,
        addition: !create && !reopen && changes ? addition : undefined,
      } } });
    };
    return { open, key: destination.draftKey, choice: choiceKey(choice) };
  }

  // Comme la navigation manuelle, attendre la sauvegarde de la trame partagée.
  useEffect(() => {
    if (!pending || !tab || !tab.active || sync.saving) return;
    if (sync.conflict || sync.error && sync.dirty) {
      setPending(undefined);
      toast.error("Vérifie la sauvegarde de la série avant d’ouvrir le chapitre.");
    } else if (sync.dirty) void sync.commit();
    else {
      setPending(undefined);
      tab.openProject(pending.search, pending.script);
    }
  }, [pending, tab, sync]);

  const family = linked && !seriesId ? links : undefined;
  const loading = sync.loading || (!!ownerId && links === undefined);
  return { current, directory, route, prepare, linked: linked?.number, family, loading, ready: links !== undefined };
}
