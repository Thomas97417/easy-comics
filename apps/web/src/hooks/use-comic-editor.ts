import { useState } from "react";
import { toast } from "sonner";
import { loadImage } from "@/lib/comic/images";
import { layoutPanels, newImage, newPage, newPanel, newText } from "@/lib/comic/model";
import type { ComicPage, Layer, LayerUpdate, Layout } from "@/lib/comic/model";
import { moveById, renumberPages } from "@/lib/comic/order";
import type { MoveTarget } from "@/lib/comic/order";
import { sampleComic, sampleLayerId } from "@/lib/comic/sample";
import { useComicProject } from "./use-comic-project";

export type ImageImportTarget = { layerId?: string; point?: { x: number; y: number } };

export function useComicEditor() {
  const project = useComicProject();
  const { comic, change } = project;
  const [pageId, setPageId] = useState(sampleComic.pages[0].id);
  const [layerId, setLayerId] = useState<string | null>(sampleLayerId);
  const page = comic.pages.find((item) => item.id === pageId) ?? comic.pages[0];
  const layer = page.layers.find((item) => item.id === layerId);

  function selectPage(id: string) {
    setPageId(id);
    setLayerId(null);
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
      layers: source.layers.map((item) => ({ ...item, id: crypto.randomUUID() })),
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

  function updateLayer(id: string, patch: LayerUpdate) {
    changePage((current) => {
      const previous = current.layers.find((item) => item.id === id);
      if (
        !previous ||
        Object.entries(patch).every(([key, value]) => previous[key as keyof Layer] === value)
      )
        return current;
      return {
        ...current,
        layers: current.layers.map((item) => (item === previous ? { ...item, ...patch } : item)),
      };
    });
  }

  function appendLayers(added: Layer[]) {
    changePage((current) => ({ ...current, layers: [...current.layers, ...added] }));
    setLayerId(added.at(-1)?.id ?? null);
  }

  function duplicateLayer(source: Layer) {
    appendLayers([
      {
        ...source,
        id: crypto.randomUUID(),
        name: `${source.name} (copie)`,
        x: source.x + 20,
        y: source.y + 20,
        locked: false,
      },
    ]);
  }

  function removeLayer(id: string) {
    changePage((current) => ({
      ...current,
      layers: current.layers.filter((item) => item.id !== id),
    }));
    if (layerId === id) setLayerId(null);
  }

  function moveLayer(id: string, target: MoveTarget) {
    changePage((current) => {
      const layers = moveById(current.layers, id, target);
      return layers === current.layers ? current : { ...current, layers };
    });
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
    const added = images.map(({ file, image }, index) =>
      newImage(page, file, image, target.point, index * 24),
    );
    changePage((current) => {
      const frame = current.layers.find((item) => item.id === target.layerId);
      if (frame && !frame.locked && (frame.kind === "image" || frame.kind === "panel")) {
        const replaced: Layer = {
          ...frame,
          kind: "image",
          source: images[0].file,
          fit: frame.kind === "image" ? frame.fit : "cover",
          imagePlacement: undefined,
        };
        return {
          ...current,
          layers: current.layers.map((item) => (item === frame ? replaced : item)),
        };
      }
      return { ...current, layers: [...current.layers, ...added] };
    });
    setLayerId(target.layerId ?? added.at(-1)?.id ?? null);
  }

  return {
    ...project,
    page,
    layer,
    selectPage,
    selectLayer: setLayerId,
    addPage,
    duplicatePage,
    removePage,
    movePage,
    updatePage: (patch: Partial<Pick<ComicPage, "name" | "width" | "height" | "background">>) =>
      changePage((current) => ({ ...current, ...patch })),
    addText: () => appendLayers([newText(page, "text")]),
    addBubble: () => appendLayers([newText(page, "bubble")]),
    addPanel: () => appendLayers([newPanel(page)]),
    addLayout: (layout: Layout) => appendLayers(layoutPanels(page, layout)),
    updateLayer,
    duplicateLayer,
    removeLayer,
    moveLayer,
    importImages,
    rename: (title: string) =>
      change((current) => (title === current.title ? current : { ...current, title })),
    newComic: () => {
      const first = newPage("Page 1");
      change(() => ({ title: "Sans titre", pages: [first] }));
      selectPage(first.id);
    },
    openSample: () => {
      change(() => sampleComic);
      setPageId(sampleComic.pages[0].id);
      setLayerId(sampleLayerId);
    },
  };
}

export type ComicEditor = ReturnType<typeof useComicEditor>;
