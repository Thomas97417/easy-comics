import { layerBase } from "./model";
import type { BubbleLayer, Comic, Geometry, ImageLayer, TextLayer, TextOptions } from "./model";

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

const sampleDialogue: BubbleLayer = {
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
        image("le-messager", "Le messager", { x: 43, y: 614, width: 438, height: 426 }),
        image("la-sentinelle", "La sentinelle", { x: 499, y: 614, width: 458, height: 426 }),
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

export const sampleWebtoon: Comic = {
  title: "La Cité d’Apex · Le signal",
  webtoon: true,
  pages: [
    {
      id: "ville", name: "La ville basse", width: 1080, height: 1530, background: "#fff4df", gapAfter: 120,
      layers: [
        text("chapter", "Chapitre", "CHAPITRE 01  /  LE SIGNAL", { x: 60, y: 80, width: 960, height: 76 },
          { color: "#a03929", font: "caption", fontSize: 44 }),
        text("title", "Titre", "LA CITÉ D’APEX", { x: 60, y: 182, width: 960, height: 200 },
          { color: "#191820", font: "display", fontSize: 146 }),
        image("la-ville-basse", "La ville basse", { x: 0, y: 490, width: 1080, height: 1040 }),
      ],
    },
    {
      id: "rencontre", name: "La rencontre", width: 1080, height: 2180, background: "#fff4df", gapAfter: 720,
      layers: [
        image("le-messager", "Le messager", { x: 40, y: 0, width: 860, height: 860 }),
        image("la-sentinelle", "La sentinelle", { x: 180, y: 1320, width: 860, height: 860 }),
        { ...sampleDialogue, x: 450, y: 755, width: 560, height: 218, fontSize: 48 },
      ],
    },
    {
      id: "signal", name: "La révélation", width: 1080, height: 1110, background: "#fff4df",
      layers: [image("le-signal", "Le signal", { x: 0, y: 0, width: 1080, height: 1110 })],
    },
  ],
};
