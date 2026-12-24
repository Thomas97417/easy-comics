import { maxComicPages } from "@my-better-t-app/backend/comic-file";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import type { BubbleBounds } from "@/lib/comic/bubbles/layout";
import { newBubble, type BubblePresetId } from "@/lib/comic/bubbles/presets";
import { loadImage } from "@/lib/comic/images";
import { copyLayerEntry, mapLayers } from "@/lib/comic/layer-stack";
import { panelTarget, insertInPanel } from "@/lib/comic/panels/contents";
import { fillFrame, layoutPanels, newImage, newPage, newPanel, newText } from "@/lib/comic/model";
import type { Comic, ComicPage, Layout } from "@/lib/comic/model";
import { moveById, renumberPages } from "@/lib/comic/order";
import { pageSpread, panoramaLayers } from "@/lib/comic/spreads";
import { editScriptLine, newScriptLayer, type ScriptLine } from "@/lib/comic/script";
import { changePlan, patchBeat, type PlanChange, type Scope } from "@/lib/comic/story/plan";
import type { MoveTarget } from "@/lib/comic/order";
import { fitPageSettings } from "@my-better-t-app/backend/page-settings";
import { noProtection, preservesProtectedEdits, protectedLayers } from "@/lib/comic/protected-edits";
import type { EditProtection } from "@/lib/comic/protected-edits";
import { extendSequence, importSequences, newSequence, sequencePanels, spaceBefore, type SequenceTemplate } from "@/lib/comic/webtoon";
import { useComicLayers } from "./use-comic-layers";
import { useComicProject, type ComicProject, type ComicProjectOptions } from "./use-comic-project";

export type ImageImportTarget = { layerId?: string; pageId?: string; inside?: boolean; point?: { x: number; y: number } };

export function useComicEditor(options?: ComicProjectOptions) {
  return useComicDraftEditor(useComicProject(options));
}

export function useComicDraftEditor(project: ComicProject, protection: EditProtection = noProtection) {
  const { comic, draftKey } = project;
  const [pageId, setPageId] = useState(comic.pages[0].id);
  const [spreadDraft, setSpreadDraft] = useState<string>();
  const page = comic.pages.find((item) => item.id === pageId) ?? comic.pages[0];
  const targets = protection.get(page.id);
  const protectedLayerIds = useMemo(() => protectedLayers(page, targets), [page, targets]);
  const layers = useComicLayers(page, changePage, protectedLayerIds);
  const latest = useRef({ draftKey, protection, comic });
  useLayoutEffect(() => { latest.current = { draftKey, protection, comic }; }, [draftKey, protection, comic]);

  function edit(update: (comic: Comic) => Comic) {
    const currentProtection = latest.current;
    if (currentProtection.draftKey !== draftKey) return;
    project.change((current) => {
      const next = update(current);
      return preservesProtectedEdits(current, next, currentProtection.protection) ? next : current;
    });
  }

  const allowHistory = (current: { draftKey: string; comic: Comic }, next: { draftKey: string; comic: Comic }) =>
    current.draftKey !== next.draftKey || preservesProtectedEdits(current.comic, next.comic, protection);

  function selectPage(id: string) {
    setPageId(id);
    layers.selectLayer(null, id);
  }

  function changePage(update: (current: ComicPage) => ComicPage, id = page.id) {
    edit((current) => {
      const previous = current.pages.find((item) => item.id === id);
      if (!previous) return current;
      const changed = update(previous);
      if (changed === previous) return current;
      const next = current.webtoon && changed.layers !== previous.layers && !protection.has(id)
        ? extendSequence(changed) : changed;
      return { ...current, pages: current.pages.map((item) => (item === previous ? next : item)) };
    });
  }

  function changePageOrder(update: (pages: ComicPage[]) => ComicPage[]) {
    edit((current) => {
      const pages = update(current.pages);
      if (pages === current.pages || !pages.length) return current;
      return { ...current, pages: renumberPages(pages) };
    });
  }

  function appendPage(next: ComicPage) {
    if (comic.pages.length >= maxComicPages) {
      toast.error("Ce projet contient déjà 100 pages ou séquences.");
      return;
    }
    changePageOrder((pages) => [...pages, next]);
    selectPage(next.id);
  }

  function addPage(layout?: Layout) {
    if (comic.webtoon) return appendPage(newSequence(comic.pages.length));
    const next = newPage(`Page ${comic.pages.length + 1}`, page);
    if (layout) next.layers = layoutPanels(next, layout);
    appendPage(next);
  }

  function duplicatePage(source: ComicPage) {
    const next = {
      ...source,
      id: crypto.randomUUID(),
      name: `${source.name} (copie)`,
      layers: source.layers.map(copyLayerEntry),
    };
    appendPage(next);
  }

  function removePage(id: string) {
    if (comic.pages.length === 1 || protection.has(id)) return;
    const index = comic.pages.findIndex((item) => item.id === id);
    if (index < 0) return;
    if (page.id === id) selectPage((comic.pages[index + 1] ?? comic.pages[index - 1]).id);
    changePageOrder((pages) => {
      const remaining = pages.filter((item) => item.id !== id);
      return remaining.length === pages.length ? pages : remaining;
    });
  }

  function movePage(id: string, target: MoveTarget) {
    // A restored draft may still be using the first page as its selection fallback.
    if (pageId !== page.id) setPageId(page.id);
    changePageOrder((pages) => moveById(pages, id, target));
  }

  async function importPanorama(file: File) {
    const pair = pageSpread(comic, page.id);
    if (!pair || protection.has(pair.left.id) || protection.has(pair.right.id)) return;
    try {
      const image = await loadImage(file);
      if (latest.current.comic !== comic || latest.current.draftKey !== draftKey) {
        toast.warning("Le projet a changé pendant l’import. Réessayez.");
        return;
      }
      const halves = panoramaLayers(pair, file, image);
      edit(current => ({
        ...current,
        pages: current.pages.map(item => {
          const half = halves.get(item.id);
          return half ? { ...item, layers: [...item.layers, half] } : item;
        }),
      }));
      layers.selectImportedLayer(halves.get(page.id)!.id);
    } catch {
      toast.error("Impossible de lire l’image panoramique.");
    }
  }

  async function importImages(files: File[], target: ImageImportTarget = {}) {
    if (!files.length || (target.layerId && protectedLayerIds.has(target.layerId))) return;
    const results = await Promise.allSettled(
      files.map(async (file) => {
        if (file.type && !file.type.startsWith("image/")) throw new Error("Fichier non image");
        return { file, image: await loadImage(file) };
      }),
    );
    const images = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    if (!images.length) {
      toast.error("Impossible de lire les images sélectionnées.");
      return;
    }
    if (images.length < files.length)
      toast.warning("Certains fichiers n’ont pas pu être importés.");
    if (target.layerId && target.inside) {
      const frameId = target.layerId;
      const groupId = crypto.randomUUID();
      const ids = images.map(() => crypto.randomUUID());
      changePage(current => {
        const panel = panelTarget(current.layers, frameId);
        if (!panel?.editable) return current;
        const added = images.map(({file}, i) => ({
          ...fillFrame(panel.frame, file), id: ids[i], border: 0, radius: 0, polygon: undefined, adjustments: undefined,
          name: file.name, fill: "transparent", opacity: 100, hidden: false,
          fit: i === 0 && panel.frame.kind === "panel" && !panel.group ? "cover" as const : "contain" as const,
        }));
        return { ...current, layers: insertInPanel(current.layers, frameId, added, groupId) };
      });
      layers.selectImportedLayer(frameId);
    } else if (target.layerId) {
      changePage((current) => {
        const next = mapLayers(current.layers, (frame) => {
          if (
            frame.id !== target.layerId ||
            frame.locked ||
            (frame.kind !== "image" && frame.kind !== "panel")
          ) return frame;
          return fillFrame(frame, images[0].file);
        });
        return next === current.layers ? current : { ...current, layers: next };
      });
      layers.selectImportedLayer(target.layerId);
    } else {
      const destination = target.pageId ? comic.pages.find(item => item.id === target.pageId) : page;
      if (!destination || latest.current.draftKey !== draftKey) return;
      const added = images.map(({ file, image }, index) =>
        newImage(destination, file, image, target.point, index * 24),
      );
      changePage((current) => ({ ...current, layers: [...current.layers, ...added] }), destination.id);
      if (destination === page) layers.selectImportedLayer(added[added.length - 1].id);
      else {
        setPageId(destination.id);
        layers.selectLayer(added[added.length - 1].id, destination.id);
      }
    }
  }

  const [incoming, setIncoming] = useState<ComicPage[]>();
  async function importEpisode(files: File[]) {
    if (!files.length || !comic.webtoon) return;
    try {
      const added = await importSequences(files);
      if (latest.current.draftKey !== draftKey) return;
      if (latest.current.comic !== comic) {
        toast.warning("Le brouillon a changé pendant l’import. Réessayez.");
        return;
      }
      if (comic.pages.length !== 1 || page.layers.length || protection.has(page.id)) {
        setIncoming(added);
        return;
      }
      changePageOrder(() => added);
      selectPage(added[0].id);
    } catch (error) {
      toast.error(error instanceof Error && error.message.includes("100 séquences") ? error.message : "Impossible de lire les images du chapitre.");
    }
  }

  function addBubble(presetId?: BubblePresetId, visible?: BubbleBounds) {
    layers.appendLayers([newBubble(page, presetId, visible)]);
  }

  return {
    ...project,
    ...layers,
    page,
    protectedLayerIds,
    protectedIdsFor: (target: ComicPage) => target === page ? protectedLayerIds : protectedLayers(target, protection.get(target.id)),
    setScenario: (scenario: string) => edit(current =>
      (current.scenario ?? "") === scenario ? current : { ...current, scenario: scenario || undefined }),
    updatePlan: (scope: Scope, update: PlanChange) => edit(current => changePlan(current, scope, update)),
    stageBeat: (id: string) => {
      if (comic.pages.length >= maxComicPages) return;
      const next = comic.webtoon ? newSequence(comic.pages.length) : newPage(`Page ${comic.pages.length + 1}`, page);
      edit(current => changePlan({ ...current, pages: [...current.pages, next] }, "chapter",
        plan => patchBeat(plan, id, { pageId: next.id })));
      return next.id;
    },
    setScene: (id: string, scene: string) => changePage(current =>
      (current.scene ?? "") === scene ? current : { ...current, scene: scene || undefined }, id),
    editScriptLine: (id: string, line: ScriptLine, field: "speaker" | "text", value: string) =>
      changePage(current => editScriptLine(current, line, field, value), id),
    addScriptLine: (target: ComicPage, kind: "bubble" | "text") => {
      const layer = newScriptLayer(target, kind);
      changePage(current => ({ ...current, layers: [...current.layers, layer] }), target.id);
      return layer.id;
    },
    isPageProtected: (id: string) => protection.has(id),
    undo: () => project.undo(allowHistory),
    redo: () => project.redo(allowHistory),
    canUndo: !!project.previousDraft && allowHistory(project, project.previousDraft),
    canRedo: !!project.nextDraft && allowHistory(project, project.nextDraft),
    selectPage,
    spreadMode: !comic.webtoon && spreadDraft === draftKey,
    setSpreadMode: (enabled: boolean) => setSpreadDraft(enabled ? draftKey : undefined),
    setReading: (patch: Pick<Comic, "readingDirection" | "firstPageAlone">) =>
      edit(current => current.webtoon ? current : { ...current, ...patch }),
    importPanorama,
    addPage,
    addSequence: (template: SequenceTemplate) => appendPage(newSequence(comic.pages.length, template)),
    addSequenceLayout: (template: SequenceTemplate) => layers.appendLayers(sequencePanels(page, template)),
    importEpisode,
    incoming,
    dismissImport: () => setIncoming(undefined),
    appendImport: () => {
      if (!incoming || comic.pages.length + incoming.length > maxComicPages) return;
      changePageOrder(pages => [...pages, ...incoming]);
      selectPage(incoming[0].id);
      setIncoming(undefined);
    },
    canReplace: !protection.size,
    replaceDraft: (replacement: Comic) => {
      edit(() => replacement);
      selectPage(replacement.pages[0].id);
    },
    insertSpace: (distance: number) => {
      if (layers.layer) changePage((current) => spaceBefore(current, layers.frame?.y ?? layers.layer!.y, distance));
    },
    setCover: () => edit((current) => ({ ...current, coverPageId: page.id })),
    duplicatePage,
    removePage,
    movePage,
    updatePage: (patch: Partial<Pick<ComicPage, "name" | "width" | "height" | "margin" | "background" | "gapAfter" | "coverOffset">>) =>
      changePage((current) => fitPageSettings({ ...current, ...patch })),
    addText: () => layers.appendLayers([newText(page, "text")]),
    addBubble,
    addPanel: () => layers.appendLayers([newPanel(page)]),
    addLayout: (layout: Layout) => layers.appendLayers(layoutPanels(page, layout)),
    importImages,
    rename: (title: string) =>
      edit((current) => (title === current.title ? current : { ...current, title })),
  };
}

export type ComicEditor = ReturnType<typeof useComicEditor>;
