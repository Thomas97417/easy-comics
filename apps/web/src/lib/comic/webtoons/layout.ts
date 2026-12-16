import { webtoonWidth } from "@my-better-t-app/backend/comic-file";
import { classicBubbleStyle } from "../bubbles/style";
import type { ComicFont } from "../fonts";
import { layerBase, type BubbleLayer, type ComicPage, type ImageLayer, type Layer, type TextLayer } from "../model";
import type { WebtoonSample } from "@my-better-t-app/backend/collection/webtoons";

type Box = [x: number, y: number, width: number, height: number];

function base(name: string, [x, y, width, height]: Box) {
  return layerBase(name, { x, y, width, height }, "");
}

// Chaque planche d’illustrations contient six cases de 512 px. Le recadrage
// reste réglable dans l’atelier, y compris pour les plans de détail.
export function panels(sample: WebtoonSample) {
  return (cell: 1 | 2 | 3 | 4 | 5 | 6, name: string, box: Box, focus = [0.5, 0.5]): ImageLayer => {
    const [, , width, height] = box;
    const side = Math.max(width, height) * 512 / 502;
    return {
      ...base(name, box), kind: "image", source: sample.art, fit: "cover", radius: 0,
      imagePlacement: {
        x: -(cell % 2 === 0 ? side : 0) - (side - width) * focus[0],
        y: -Math.floor((cell - 1) / 2) * side - (side - height) * focus[1],
        width: side * 2, height: side * 3,
      },
    };
  };
}

export function sequences(sample: WebtoonSample, background: string) {
  let index = 0;
  return (name: string, height: number, gapAfter: number, ...layers: Layer[]): ComicPage => {
    const id = sample.slug + "-" + ++index;
    return {
      id, name, width: webtoonWidth, height, background, gapAfter,
      layers: layers.map((layer, i) => ({ ...layer, id: id + "-" + (i + 1) })),
    };
  };
}

export function words(
  text: string, box: Box, font: ComicFont, fontSize: number, color: string,
  align: TextLayer["align"] = "center", fill = "transparent",
): TextLayer {
  return {
    ...base(text.replaceAll("\n", " ").slice(0, 40), box), kind: "text", text, font, fontSize, color,
    align, verticalAlign: "center", fill,
  };
}

export function speech(
  text: string, box: Box, side: "top" | "bottom", tip: number, size = 56,
): BubbleLayer {
  return {
    ...words(text, box, "comic-neue", size, "#21192a"),
    kind: "bubble", fill: "#fffefa", border: 5,
    bubbleStyle: {
      ...classicBubbleStyle, shape: "oval", tailSide: side, tailTip: tip,
      tailLength: 23, tailPosition: tip < 50 ? 34 : 66,
    },
  };
}

export function sound(text: string, box: Box, size: number, rotation: number, color = "#ffffff") {
  return {
    ...words(text, box, "bangers", size, color), rotation,
    textStroke: { enabled: true, width: 9, color: "#2b1916" },
  };
}
