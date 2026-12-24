import { layoutBounds } from "@my-better-t-app/backend/agent/layout";
import { centeredBounds, type Geometry } from "@my-better-t-app/backend/geometry";
import { pageFormats } from "@my-better-t-app/backend/page-settings";
import type { Point } from "./geometry";
import type { EffectStyle, SoundStyle } from "./graphics/styles";
import type { BubbleStyle } from "./bubbles/style";
import type { ComicFont } from "./fonts";
import type { ImageAdjustments } from "./image-adjustments";
import type { StoryPlan } from "@my-better-t-app/backend/story-plan";

export { centeredBounds, layoutBounds, type Geometry };

type LayerBase = Geometry & {
  id: string;
  name: string;
  opacity: number;
  flipX: boolean;
  flipY: boolean;
  hidden: boolean;
  overflow?: boolean;
  locked: boolean;
  fill: string;
  border: number;
  borderColor: string;
};

export type ImagePlacement = Omit<Geometry, "rotation">;

export type ImageLayer = LayerBase & {
  kind: "image";
  source: string | Blob;
  adjustments?: ImageAdjustments;
  fit: "cover" | "contain";
  radius: number;
  polygon?: Point[];
  // Image bounds in frame coordinates before rotation and mirroring.
  imagePlacement?: ImagePlacement;
};

export type PanelLayer = LayerBase & {
  kind: "panel";
  polygon?: Point[];
  radius: number;
};

export type FrameLayer = ImageLayer | PanelLayer;
export type EffectLayer = LayerBase & { kind: "effect"; effect: EffectStyle };

export type TextStroke = {
  enabled: boolean;
  color: string;
  width: number;
};

export type TextOptions = {
  text: string;
  fontSize: number;
  font: ComicFont;
  color: string;
  textStroke?: TextStroke;
  align: "left" | "center" | "right";
  verticalAlign?: "top" | "center" | "bottom";
};

export type BubbleLayer = LayerBase & TextOptions & {
  kind: "bubble";
  speaker?: string;
  secondSpeaker?: string;
  bubbleStyle?: BubbleStyle;
  // The blank line between replies, even if a reply contains its own paragraphs.
  dialogueBreak?: number;
  // When set, fit the replies separately in reading order. The first uses fontSize.
  secondFontSize?: number;
};
export type TextLayer = (LayerBase & TextOptions & { kind: "text"; sound?: SoundStyle }) | BubbleLayer;
export type Layer = FrameLayer | TextLayer | EffectLayer;
export type LayerKind = Layer["kind"];
export type LayerUpdate = Partial<
  Omit<LayerBase, "id" | "locked"> &
    Pick<ImageLayer, "fit" | "radius" | "imagePlacement" | "polygon" | "adjustments"> &
    { effect: EffectStyle; sound: SoundStyle } &
    Pick<BubbleLayer, "bubbleStyle" | "dialogueBreak" | "secondFontSize"> &
    TextOptions
>;
export type LayerEdit = { id: string; patch: LayerUpdate };

export type LayerGroup = {
  kind: "group";
  id: string;
  name: string;
  locked: boolean;
  // The bottom layer supplies the editable outline of a clipped group.
  panel?: true;
  layers: LayerEntry[];
};

export type LayerEntry = Layer | LayerGroup;

export type ComicPage = {
  id: string;
  name: string;
  scene?: string;
  width: number;
  height: number;
  margin?: number;
  gapAfter?: number;
  coverOffset?: number;
  background: string;
  layers: LayerEntry[];
};

export type Comic = {
  title: string;
  scenario?: string;
  plot?: Omit<StoryPlan, "summary">;
  seriesPlot?: StoryPlan;
  pages: ComicPage[];
  webtoon?: true;
  readingDirection?: "ltr" | "rtl";
  firstPageAlone?: boolean;
  coverPageId?: string;
  targetSeries?: string;
};

export const layerLabels = {
  image: "Image",
  text: "Texte",
  bubble: "Bulle",
  panel: "Case",
  effect: "Effet graphique",
} satisfies Record<LayerKind, string>;

export function layerTypeLabel(layer: Layer) {
  return layer.kind === "text" && layer.sound ? "Onomatopée" : layerLabels[layer.kind];
}

export { pageFormats };

export const layouts = [
  { id: "strips", name: "3 bandes" },
  { id: "grid", name: "Grille de 4 cases" },
  { id: "split", name: "2 cases côte à côte" },
] as const;

export type Layout = (typeof layouts)[number]["id"];

export function newPage(
  name: string,
  format: Pick<ComicPage, "width" | "height"> = pageFormats[0],
): ComicPage {
  return {
    id: crypto.randomUUID(),
    name,
    width: format.width,
    height: format.height,
    background: "#ffffff",
    layers: [],
  };
}

export function layerBase(
  name: string,
  bounds: Omit<Geometry, "rotation">,
  id: string = crypto.randomUUID(),
): LayerBase {
  return {
    ...bounds,
    id,
    name,
    rotation: 0,
    opacity: 100,
    flipX: false,
    flipY: false,
    hidden: false,
    locked: false,
    fill: "transparent",
    border: 0,
    borderColor: "#191820",
  };
}

export function newText(page: ComicPage, kind: TextLayer["kind"]): TextLayer {
  const bubble = kind === "bubble";
  return {
    ...layerBase(layerLabels[kind], centeredBounds(page, 330, bubble ? 140 : 100)),
    kind,
    text: bubble ? "Écris ton dialogue…" : "Ton texte",
    font: bubble ? "comic-neue" : "body",
    fontSize: bubble ? 30 : 52,
    color: "#191820",
    align: "center",
    verticalAlign: "center",
    fill: bubble ? "#ffffff" : "transparent",
    border: bubble ? 4 : 0,
  };
}

export function newPanel(page: ComicPage, bounds = centeredBounds(page, 380, 300)): PanelLayer {
  return {
    ...layerBase("Case", bounds),
    kind: "panel",
    fill: "#f3f0fa",
    border: 5,
    radius: 0,
  };
}

export function layoutPanels(page: ComicPage, layout: Layout): PanelLayer[] {
  return layoutBounds(page, layout).map((bounds) => newPanel(page, bounds));
}

export function fillFrame(frame: ImageLayer | PanelLayer, source: Blob): ImageLayer {
  return {
    ...frame, kind: "image", source,
    fit: frame.kind === "image" ? frame.fit : "cover",
    imagePlacement: undefined,
  };
}

export function newImage(
  page: ComicPage,
  file: File,
  image: HTMLImageElement,
  point?: { x: number; y: number },
  offset = 0,
): ImageLayer {
  const scale = Math.min(
    1,
    (page.width * 0.72) / image.naturalWidth,
    (page.height * 0.72) / image.naturalHeight,
  );
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const bounds = centeredBounds(page, width, height);
  if (point) {
    bounds.x = Math.min(page.width - width, Math.max(0, Math.round(point.x - width / 2)));
    bounds.y = Math.min(page.height - height, Math.max(0, Math.round(point.y - height / 2)));
  }
  bounds.x = Math.min(page.width - width, bounds.x + offset);
  bounds.y = Math.min(page.height - height, bounds.y + offset);
  return {
    ...layerBase(file.name.replace(/\.[^.]+$/, "") || "Image", bounds),
    kind: "image",
    source: file,
    fit: "cover",
    radius: 0,
  };
}
