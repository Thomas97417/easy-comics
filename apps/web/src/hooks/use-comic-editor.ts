import { useState } from "react";
import { toast } from "sonner";
import { bubblePresets } from "@/lib/comic/bubbles/presets";
import type { BubblePresetId } from "@/lib/comic/bubbles/presets";
import { loadImage } from "@/lib/comic/images";
import { copyLayerEntry, mapLayers } from "@/lib/comic/layer-stack";
import { layoutPanels, newImage, newPage, newPanel, newText } from "@/lib/comic/model";
import type { ComicPage, Layout } from "@/lib/comic/model";
import { moveById, renumberPages } from "@/lib/comic/order";
import type { MoveTarget } from "@/lib/comic/order";
import { pageMargin } from "@/lib/comic/page-margins";
import { sampleComic, sampleLayerId } from "@/lib/comic/sample";
import { useComicLayers } from "./use-comic-layers";
import { useComicProject, type ComicProjectOptions } from "./use-comic-project";

export type ImageImportTarget = { layerId?: string; point?: { x: number; y: number } };

export function useComicEditor(options?: ComicProjectOptions) {
  const project = useComicProject(options);
  const { comic, change } = project;
  const [pageId, setPageId] = useState(comic.pages[0].id);
  const page = comic.pages.find((item) => item.id === pageId) ?? comic.pages[0];
  const layers = useComicLayers(page, changePage);

  function selectPage(id: string) {
    setPageId(id);
    layers.selectLayer(null, id);
  }

  function changePage(update: (current: ComicPage) => ComicPage, id = page.id) {
    change((current) => {
      const previous = current.pages.find((item) => item.id === id);
      if (!previous) return current;
      const next = update(previous);
      if (next === previous) return current;
      return { ...current, pages: current.pages.map((item) => (item === previous ? next : item)) };
    });
  }

  function changePageOrder(update: (pages: ComicPage[]) => ComicPage[]) {
    change((current) => {
      const pages = update(current.pages);
      if (pages === current.pages || !pages.length) return current;
      return { ...current, pages: renumberPages(pages) };
    });
  }

  function appendPage(next: ComicPage) {
    changePageOrder((pages) => [...pages, next]);
    selectPage(next.id);
  }

  function addPage(layout?: Layout) {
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
    if (comic.pages.length === 1) return;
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

  async function importImages(files: File[], target: ImageImportTarget = {}) {
    if (!files.length) return;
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
    if (target.layerId) {
      changePage((current) => {
        const next = mapLayers(current.layers, (frame) => {
          if (
            frame.id !== target.layerId ||
            frame.locked ||
            (frame.kind !== "image" && frame.kind !== "panel")
          ) return frame;
          return {
            ...frame,
            kind: "image",
            source: images[0].file,
            fit: frame.kind === "image" ? frame.fit : "cover",
            imagePlacement: undefined,
          };
        });
        return next === current.layers ? current : { ...current, layers: next };
      });
      layers.selectImportedLayer(target.layerId);
    } else {
      const added = images.map(({ file, image }, index) =>
        newImage(page, file, image, target.point, index * 24),
      );
      changePage((current) => ({ ...current, layers: [...current.layers, ...added] }));
      layers.selectImportedLayer(added[added.length - 1].id);
    }
  }

  function addBubble(presetId?: BubblePresetId) {
    const preset = bubblePresets.find(({ id }) => id === presetId) ?? bubblePresets[0];
    layers.appendLayers([{ ...newText(page, "bubble"), ...preset.appearance, text: preset.text }]);
  }

  return {
    ...project,
    ...layers,
    page,
    selectPage,
    addPage,
    duplicatePage,
    removePage,
    movePage,
    updatePage: (patch: Partial<Pick<ComicPage, "name" | "width" | "height" | "margin" | "background">>) =>
      changePage((current) => {
        const next = { ...current, ...patch };
        if (next.margin !== undefined) next.margin = pageMargin(next);
        return next;
      }),
    addText: () => layers.appendLayers([newText(page, "text")]),
    addBubble,
    addPanel: () => layers.appendLayers([newPanel(page)]),
    addLayout: (layout: Layout) => layers.appendLayers(layoutPanels(page, layout)),
    importImages,
    rename: (title: string) =>
      change((current) => (title === current.title ? current : { ...current, title })),
    newComic: () => {
      const first = newPage("Page 1");
      project.replace({ title: "Sans titre", pages: [first] });
      selectPage(first.id);
    },
    openSample: () => {
      project.replace(sampleComic);
      setPageId(sampleComic.pages[0].id);
      layers.selectLayer(sampleLayerId, sampleComic.pages[0].id);
    },
  };
}

export type ComicEditor = ReturnType<typeof useComicEditor>;
