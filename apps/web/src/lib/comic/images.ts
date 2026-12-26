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

export async function resized(source: Blob | string, maxSide: number, quality: number) {
  const img = await loadImage(source);
  const factor = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * factor));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * factor));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Impossible de préparer cette image.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (file) => (file ? resolve(file) : reject(new Error("Image illisible."))),
      "image/jpeg",
      quality,
    );
  });
}
