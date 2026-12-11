import type { ImageLayer } from "./model";

type Decoding = {
  image: HTMLImageElement;
  ready: Promise<HTMLImageElement>;
};

const bundledImages = new Map<string, Decoding>();
const importedImages = new WeakMap<Blob, Decoding>();

function cachedImage(source: ImageLayer["source"]) {
  return typeof source === "string" ? bundledImages.get(source) : importedImages.get(source);
}

export function loadImage(source: ImageLayer["source"]) {
  const cached = cachedImage(source);
  if (cached) return cached.ready;

  const image = new Image();
  const url = typeof source === "string" ? source : URL.createObjectURL(source);
  image.src = url;
  const ready = image
    .decode()
    .then(() => image)
    .finally(() => {
      if (typeof source !== "string") URL.revokeObjectURL(url);
    });
  if (typeof source === "string") bundledImages.set(source, { image, ready });
  else importedImages.set(source, { image, ready });
  return ready;
}

export function decodedImage(source: ImageLayer["source"]) {
  const image = cachedImage(source)?.image;
  return image?.complete && image.naturalWidth ? image : undefined;
}
