import { maxAnnotationImages, type Annotation } from "@my-better-t-app/backend/agent/annotations";
import type { AgentPlan } from "@my-better-t-app/backend/agent/commands";
import type { StoryboardSource } from "@my-better-t-app/backend/agent/storyboard";
import type { Point } from "../geometry";
import { layerLocation, layerLocations, panelFrame } from "../layer-stack";
import type { ComicPage, ImageLayer } from "../model";
import { layerContainsPoint } from "../panels/selection";
import type { FileId } from "./files";
import { organizeStoryboard } from "./storyboard";
import { sectionId } from "./storyboard-content";

export type IllustratedTurn = {
  _id: string;
  plan?: string;
  outputs: FileId[];
  storyboardSource?: StoryboardSource;
};

// Sequence previews have a canvas but no individual DOM targets.
export function layerAtPoint(page: ComicPage, point: Point) {
  return layerLocations(page.layers).reverse().find(({ entry, ancestors }) =>
    entry.kind !== "group" && !entry.hidden && entry.opacity > 0 && layerContainsPoint(entry, point) &&
    ancestors.every((group) => {
      const frame = panelFrame(group);
      return !frame || (!frame.hidden && ((entry.overflow && group === ancestors.at(-1)) || layerContainsPoint(frame, point)));
    }),
  )?.entry;
}

export function studioImages(page: ComicPage, layerId: string): ImageLayer[] {
  const location = layerLocation(page.layers, layerId);
  if (!location) return [];
  const { entry, ancestors } = location;
  const parent = ancestors.at(-1);
  const targets = entry.kind === "panel" && parent && panelFrame(parent) === entry ? parent.layers : [entry];
  return layerLocations(targets, ancestors).flatMap(({ entry, ancestors }) =>
    entry.kind === "image" && !entry.hidden && entry.opacity > 0 && !ancestors.some((group) => panelFrame(group)?.hidden)
      ? [entry] : []);
}

export type DraftImage =
  | { id: string; image: ImageLayer; pageId: string; index?: number }
  | { id: string; file: FileId; index: number; label: string };

export function layerImage(pageId: string, image: ImageLayer, index?: number): DraftImage {
  return { id: pageId + "/" + image.id, pageId, image, index };
}

export function annotationImages(pages: ComicPage[], notes: Annotation[], turns: IllustratedTurn[]) {
  const unique = new Map<string, DraftImage>();
  const sheets = new Map<string, ReturnType<typeof organizeStoryboard>>();
  notes.forEach((note, index) => {
    const { studio, pageId, sourceTurnId, commandIndex } = note;
    if (studio) {
      const page = pages.find((item) => item.id === pageId);
      if (!page || studio.ui || !studio.layerId) return;
      for (const image of studioImages(page, studio.layerId)) {
        const ref = layerImage(pageId, image, index);
        if (!unique.has(ref.id)) unique.set(ref.id, ref);
      }
      return;
    }
    if (commandIndex === undefined && !note.sectionId) return;
    const turn = turns.find((item) => item._id === sourceTurnId);
    if (!turn?.plan || !turn.outputs.length) return;
    if (!sheets.has(turn._id)) {
      const plan: AgentPlan = JSON.parse(turn.plan);
      sheets.set(turn._id, organizeStoryboard(plan.commands, pages, turn.storyboardSource));
    }
    const sheet = sheets.get(turn._id)?.find((item) => item.id === pageId);
    for (const section of sheet?.sections ?? []) {
      if (note.sectionId && sectionId(section) !== note.sectionId) continue;
      for (const step of section.steps) {
        if (!step.illustration || (commandIndex !== undefined && step.index !== commandIndex)) continue;
        const file = turn.outputs[step.illustration - 1];
        if (file && !unique.has(file)) unique.set(file, { id: file, index, file, label: note.label });
      }
    }
  });
  return [...unique.values()];
}

export function limitDraftImages(items: DraftImage[]) {
  const images = items.slice(0, maxAnnotationImages);
  const notice = items.length > images.length
    ? `Seules les ${images.length} premières images sur ${items.length} seront jointes.`
    : undefined;
  return { images, notice };
}

export function draftImageInputs(page: ComicPage, images: DraftImage[]) {
  const selected = new Set<string>();
  const attachments: ImageLayer[] = [];
  const sources: ImageLayer[] = [];
  const annotations: ({ index: number } & ({ file: FileId } | { image: ImageLayer }))[] = [];
  for (const ref of images) {
    if ("file" in ref) {
      annotations.push({ index: ref.index, file: ref.file });
    } else if (ref.index !== undefined) {
      if (ref.pageId === page.id) sources.push(ref.image);
      else annotations.push({ index: ref.index, image: ref.image });
    } else {
      const current = page.id === ref.pageId && layerLocation(page.layers, ref.image.id)?.entry;
      if (current && current.kind === "image" && current.source === ref.image.source) {
        selected.add(ref.image.id);
        sources.push(ref.image);
      } else {
        // Keep the preview the user chose if the page or the original drawing changed.
        attachments.push(ref.image);
      }
    }
  }
  return { selected, attachments, sources, annotations };
}
