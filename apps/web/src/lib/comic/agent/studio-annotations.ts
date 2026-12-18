import type { Annotation, AnnotationTarget } from "@my-better-t-app/backend/agent/annotations";
import { clamp, type Point } from "../geometry";
import { layerLocation } from "../layer-stack";
import type { Comic, ComicPage } from "../model";
import { annotationImages, layerAtPoint, type IllustratedTurn } from "./annotation-images";

export type StudioAnchor = Point & { element: Element };
export type StudioPick = { target: AnnotationTarget; anchor: StudioAnchor };

export function wholePage(page: ComicPage): AnnotationTarget {
  return { pageId: page.id, label: page.name.trim().slice(0, 200) || "Planche", studio: {} };
}

function anchorAt(element: Element, click?: Point): StudioAnchor {
  const box = element.getBoundingClientRect();
  return {
    element,
    x: click && box.width ? clamp((click.x - box.left) / box.width, 0, 1) : 0.5,
    y: click && box.height ? clamp((click.y - box.top) / box.height, 0, 1) : 0.5,
  };
}

// Only use control labels. Never copy input values, chat messages or account details.
function controlLabel(element: Element) {
  const region = element.closest("aside, main, header, [role=tablist]");
  const area = region?.getAttribute("aria-label") ?? "Atelier";
  const label = element.getAttribute("aria-label") ||
    (element.matches("button") && !element.closest("aside") ? element.getAttribute("title") || element.textContent : "");
  return [area, label?.trim().slice(0, 90)].filter(Boolean).join(" · ");
}

export function pickStudioTarget(pages: ComicPage[], active: ComicPage, element: Element, click?: Point): StudioPick {
  const board = element.closest<HTMLElement>("[data-annotation-page]");
  const row = element.closest<HTMLElement>("[data-sortable-id], [data-page-thumbnail]");
  const pageId = board?.dataset.annotationPage ?? row?.dataset.pageThumbnail ?? row?.dataset.sortableId;
  const page = pages.find((item) => item.id === pageId) ?? active;
  const target = wholePage(page);
  if (row && page.id === pageId) return { target, anchor: anchorAt(row, click) };

  const layerId = element.closest<HTMLElement>("[data-layer-id]")?.dataset.layerId ?? row?.dataset.sortableId;
  const layer = layerId ? layerLocation(page.layers, layerId)?.entry : undefined;
  const label = (name?: string) => name ? " · " + name.slice(0, 100) : "";
  if (board && page.id === pageId) {
    const anchor = anchorAt(board, click);
    const point = { x: Math.round(anchor.x * page.width), y: Math.round(anchor.y * page.height) };
    const hit = layer ?? layerAtPoint(page, point);
    return {
      anchor,
      target: {
        ...target, label: target.label + label(hit?.name),
        studio: { point, layerId: hit?.id },
      },
    };
  }
  if (row && layer) {
    return { anchor: anchorAt(row, click), target: { ...target, label: target.label + label(layer.name), studio: { layerId: layer.id } } };
  }
  const control = element.closest("button, a, input, textarea, select, [role=tab], [role=slider]") ?? element;
  return {
    anchor: anchorAt(control, click),
    target: {
      ...target, label: controlLabel(control) + label(layer?.name), studio: { ui: true, layerId: layer?.id },
    },
  };
}

export function studioRequest(comic: Comic, active: ComicPage, notes: Annotation[], turns: IllustratedTurn[] = []) {
  const targets = notes.filter((note) => note.studio);
  const pages = new Set(targets.map((note) => note.pageId));
  const page = pages.size && !pages.has(active.id)
    ? comic.pages.find((item) => pages.has(item.id)) ?? active
    : active;
  const missing = targets.some(({ pageId, studio }) => {
    const source = comic.pages.find((item) => item.id === pageId);
    return !source || (studio?.layerId && !layerLocation(source.layers, studio.layerId)) ||
      (studio?.point && (studio.point.x > source.width || studio.point.y > source.height));
  });
  const { images, notice } = annotationImages(comic.pages, notes, turns);
  return {
    page, images,
    // readProject only exposes the layers of the page that can be edited.
    annotations: notes.length ? notes.map((note) => note.studio?.layerId && note.pageId !== page.id
      ? { ...note, studio: note.studio.point ? { point: note.studio.point } : { ui: true as const } }
      : note) : undefined,
    issue: missing ? "Une zone annotée est absente du projet. Appliquez la proposition correspondante ou retirez l’annotation." : undefined,
    notice: [
      pages.size > 1 && `Seule « ${page.name} » sera modifiable. Les autres pages servent de référence.`,
      notice,
    ].filter(Boolean).join(" ") || undefined,
  };
}
