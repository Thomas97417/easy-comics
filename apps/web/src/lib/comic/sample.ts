import type { BubbleAppearance } from "./bubbles/presets";
import { layerBase } from "./model";
import type { BubbleLayer, Comic, ComicPage, Geometry, ImageLayer, TextLayer, TextOptions } from "./model";

type Bounds = Omit<Geometry, "rotation">;

function image(id: string, name: string, bounds: Bounds): ImageLayer {
  return {
    ...layerBase(name, bounds, id),
    kind: "image",
    source: `/comic/${id}.webp`,
    fit: "cover",
    border: 6,
    radius: 0,
  };
}

function text(
  id: string,
  name: string,
  content: string,
  bounds: Bounds,
  options: Pick<TextOptions, "font" | "fontSize" | "color">,
): TextLayer {
  return {
    ...layerBase(name, bounds, id),
    kind: "text",
    text: content,
    align: "left",
    ...options,
  };
}

const messenger = image("le-messager", "Le messager", { x: 43, y: 614, width: 438, height: 426 });
const sentinel = image("la-sentinelle", "La sentinelle", { x: 499, y: 614, width: 458, height: 426 });
export const sampleDialogue: BubbleLayer = {
  ...text(
    "dialogue",
    "Dialogue",
    "Tu l’as entendu ?",
    { x: 532, y: 636, width: 306, height: 103 },
    { color: "#191820", font: "body", fontSize: 27 },
  ),
  kind: "bubble",
  align: "center",
  fill: "#fffbf2",
  border: 4,
};
export const sampleLayerId = sampleDialogue.id;

export const sampleComic: Comic = {
  title: "La Cité d’Apex",
  pages: [
    {
      id: "apex",
      name: "Page 1",
      width: 1000,
      height: 1400,
      background: "#fff4df",
      layers: [
        image("la-ville-basse", "La ville basse", { x: 43, y: 223, width: 914, height: 373 }),
        messenger,
        sentinel,
        image("le-signal", "Le signal", { x: 43, y: 1058, width: 914, height: 299 }),
        text(
          "chapter",
          "Chapitre",
          "CHAPITRE 01  /  LE SIGNAL",
          {
            x: 46,
            y: 40,
            width: 900,
            height: 46,
          },
          { color: "#a03929", font: "caption", fontSize: 24 },
        ),
        text(
          "title",
          "Titre",
          "LA CITÉ D’APEX",
          {
            x: 43,
            y: 73,
            width: 916,
            height: 134,
          },
          { color: "#191820", font: "display", fontSize: 140 },
        ),
        sampleDialogue,
        {
          ...text(
            "place",
            "Cartouche",
            "APEX, SECTEUR 07",
            {
              x: 68,
              y: 247,
              width: 277,
              height: 52,
            },
            { color: "#191820", font: "caption", fontSize: 21 },
          ),
          align: "center",
          fill: "#ffd782",
          border: 4,
        },
      ],
    },
  ],
};

export function customizeSample(dialogue: string, appearance: BubbleAppearance) {
  const [page, ...rest] = sampleComic.pages;
  const bubble: BubbleLayer = {
    ...sampleDialogue,
    ...appearance,
    text: dialogue,
    font: "comic-neue",
    fontSize: 34,
    width: 360,
    height: 136,
  };
  const layers = page.layers.map((layer) => layer.id === bubble.id ? bubble : layer);
  const comic: Comic = { ...sampleComic, pages: [{ ...page, layers }, ...rest] };

  // Recadrer la bande centrale en gardant la bulle au même endroit que dans l’atelier.
  const preview: ComicPage = {
    ...page,
    width: sentinel.x + sentinel.width - messenger.x,
    height: messenger.height,
    layers: [messenger, sentinel, bubble].map((layer) => ({
      ...layer, x: layer.x - messenger.x, y: layer.y - messenger.y,
    })),
  };
  return { comic, preview };
}
