import type { BubbleStyle } from "./bubbles/style";
import type { ComicFont } from "./fonts";

export type Geometry = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

type LayerBase = Geometry & {
  id: string;
  name: string;
  opacity: number;
  flipX: boolean;
  flipY: boolean;
  hidden: boolean;
  locked: boolean;
  fill: string;
  border: number;
  borderColor: string;
};

export type ImagePlacement = Omit<Geometry, "rotation">;

export type ImageLayer = LayerBase & {
  kind: "image";
  source: string | Blob;
  fit: "cover" | "contain";
  radius: number;
  // Image bounds in frame coordinates before rotation and mirroring.
  imagePlacement?: ImagePlacement;
};

export type PanelLayer = LayerBase & {
  kind: "panel";
  radius: number;
};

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

export type BubbleLayer = LayerBase & TextOptions & { kind: "bubble"; bubbleStyle?: BubbleStyle };
export type TextLayer = (LayerBase & TextOptions & { kind: "text" }) | BubbleLayer;
export type Layer = ImageLayer | PanelLayer | TextLayer;
export type LayerKind = Layer["kind"];
export type LayerUpdate = Partial<
  Omit<LayerBase, "id" | "locked"> &
    Pick<ImageLayer, "fit" | "radius" | "imagePlacement"> &
    Pick<BubbleLayer, "bubbleStyle"> &
    TextOptions
>;
export type LayerEdit = { id: string; patch: LayerUpdate };

export type LayerGroup = {
  kind: "group";
  id: string;
  name: string;
  locked: boolean;
  layers: LayerEntry[];
};

export type LayerEntry = Layer | LayerGroup;

export type ComicPage = {
  id: string;
  name: string;
  width: number;
  height: number;
  margin?: number;
  background: string;
  layers: LayerEntry[];
};

export type Comic = { title: string; pages: ComicPage[] };

export const layerLabels = {
  image: "Image",
  text: "Texte",
  bubble: "Bulle",
  panel: "Case",
} satisfies Record<LayerKind, string>;

export const pageFormats = [
  { name: "Portrait", width: 1000, height: 1400 },
  { name: "Carré", width: 1200, height: 1200 },
  { name: "Paysage", width: 1400, height: 1000 },
];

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

function centeredBounds(page: ComicPage, width: number, height: number) {
  const fittedWidth = Math.min(width, Math.round(page.width * 0.9));
  const fittedHeight = Math.min(height, Math.round(page.height * 0.9));
  return {
    x: Math.round((page.width - fittedWidth) / 2),
    y: Math.round((page.height - fittedHeight) / 2),
    width: fittedWidth,
    height: fittedHeight,
  };
}

export function newText(page: ComicPage, kind: TextLayer["kind"]): TextLayer {
  const bubble = kind === "bubble";
  return {
    ...layerBase(layerLabels[kind], centeredBounds(page, 330, bubble ? 140 : 100)),
    kind,
    text: bubble ? "Écris ton dialogue…" : "Ton texte",
    font: "body",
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

export function layoutBounds(page: Pick<ComicPage, "width" | "height">, layout: Layout) {
  const columns = layout === "strips" ? 1 : 2;
  const rows = layout === "strips" ? 3 : layout === "grid" ? 2 : 1;
  const margin = Math.round(Math.min(page.width, page.height) * 0.045);
  const gutter = Math.round(margin * 0.45);
  const width = Math.floor((page.width - 2 * margin - (columns - 1) * gutter) / columns);
  const height = Math.floor((page.height - 2 * margin - (rows - 1) * gutter) / rows);
  return Array.from({ length: columns * rows }, (_, index) => ({
    x: margin + (index % columns) * (width + gutter),
    y: margin + Math.floor(index / columns) * (height + gutter),
    width,
    height,
  }));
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
