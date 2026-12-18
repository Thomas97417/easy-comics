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

function studioImages(page: ComicPage, layerId: string): ImageLayer[] {
  const location = layerLocation(page.layers, layerId);
  if (!location) return [];
  const { entry, ancestors } = location;
  const parent = ancestors.at(-1);
  const targets = entry.kind === "panel" && parent && panelFrame(parent) === entry ? parent.layers : [entry];
  return layerLocations(targets, ancestors).flatMap(({ entry, ancestors }) =>
    entry.kind === "image" && !entry.hidden && entry.opacity > 0 && !ancestors.some((group) => panelFrame(group)?.hidden)
      ? [entry] : []);
}

type Reference = { index: number } & ({ image: ImageLayer } | { file: FileId });

export function annotationImages(pages: ComicPage[], notes: Annotation[], turns: IllustratedTurn[]) {
  const unique = new Map<string, Reference>();
  const sheets = new Map<string, ReturnType<typeof organizeStoryboard>>();
  notes.forEach((note, index) => {
    const { studio, pageId, sourceTurnId, commandIndex } = note;
    if (studio) {
      const page = pages.find((item) => item.id === pageId);
      if (!page || studio.ui || !studio.layerId) return;
      for (const image of studioImages(page, studio.layerId)) {
        const key = pageId + "/" + image.id;
        if (!unique.has(key)) unique.set(key, { index, image });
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
        if (file && !unique.has(file)) unique.set(file, { index, file });
      }
    }
  });
  const images = [...unique.values()].slice(0, maxAnnotationImages);
  const notice = unique.size > images.length ? `Seules les ${images.length} premières images sur ${unique.size} seront jointes.`
    : images.length === 1 ? "1 image sera jointe aux annotations."
    : images.length ? `${images.length} images seront jointes aux annotations.` : undefined;
  return { images, notice };
}
