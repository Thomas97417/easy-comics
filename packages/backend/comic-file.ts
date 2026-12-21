export const comicFileType = "application/octet-stream";
export const maxComicFileSize = 80 * 1024 * 1024;
export const maxThumbnailSize = 512 * 1024;
export const maxManifestSize = 2 * 1024 * 1024;
export const maxComicPages = 100;
export const maxPublicationPageSize = 5 * 1024 * 1024;
export const maxComicTitleLength = 120;
export const maxSynopsisLength = 600;
export const maxCommentLength = 2000;
export const maxCreatorBioLength = 280;

export type ComicAsset = { size: number; type: string };

export function hasJpegSignature(bytes: Uint8Array) {
  return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
}

type ComicManifest = {
  version: 1;
  comic: { title: string; pages: unknown[]; webtoon?: true; coverPageId?: string; targetSeries?: string };
  assets: ComicAsset[];
};

function isAsset(asset: unknown): asset is ComicAsset {
  return (
    typeof asset === "object" &&
    asset !== null &&
    "size" in asset &&
    typeof asset.size === "number" &&
    Number.isSafeInteger(asset.size) &&
    asset.size > 0 &&
    "type" in asset &&
    typeof asset.type === "string" &&
    asset.type.length <= 100
  );
}

function isManifest(value: unknown): value is ComicManifest {
  if (typeof value !== "object" || value === null || !("comic" in value)) return false;
  const { comic } = value;
  return (
    "version" in value && value.version === 1 &&
    typeof comic === "object" && comic !== null &&
    "title" in comic && typeof comic.title === "string" &&
    "pages" in comic && Array.isArray(comic.pages) &&
    "assets" in value && Array.isArray(value.assets) && value.assets.every(isAsset)
  );
}

// The archive starts with the JSON byte length, then the JSON and its original image bytes.
export async function readManifestSize(file: Blob) {
  if (file.size < 4) throw new Error("Taille du projet invalide.");
  return new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0);
}

export async function inspectComicFile(file: Blob, totalSize = file.size) {
  if (totalSize > maxComicFileSize || totalSize < file.size) throw new Error("Taille du projet invalide.");
  const length = await readManifestSize(file);
  const offset = 4 + length;
  if (length > maxManifestSize || offset > file.size) throw new Error("Projet illisible.");
  const manifest: unknown = JSON.parse(await file.slice(4, offset).text());
  if (!isManifest(manifest)) throw new Error("Projet illisible.");
  if (!manifest.comic.pages.length || manifest.comic.pages.length > maxComicPages) {
    throw new Error(`Le projet doit contenir entre 1 et ${maxComicPages} pages.`);
  }
  if (manifest.assets.reduce((end, image) => end + image.size, offset) !== totalSize) {
    throw new Error("Fichiers image incomplets.");
  }
  const { webtoon, coverPageId, targetSeries } = manifest.comic;
  if ((webtoon !== undefined && webtoon !== true) ||
    (coverPageId !== undefined && typeof coverPageId !== "string") ||
    (targetSeries !== undefined && (typeof targetSeries !== "string" || targetSeries.length > 64))) {
    throw new Error("Format de projet invalide.");
  }
  const slices = webtoon ? manifest.comic.pages.flatMap((page) => sequenceSlices(page)) : undefined;
  return { manifest, offset, slices };
}

export const webtoonWidth = 1080;
export const maxSequenceHeight = 4000;
export const maxWebtoonGap = 1600;

// Le navigateur et Convex calculent les mêmes tranches à partir du brouillon.
export function sequenceSlices(page: unknown, limit = 2160) {
  if (!page || typeof page !== "object" || !("width" in page) || !("height" in page)) {
    throw new Error("Séquence illisible.");
  }
  const { width, height } = page;
  const gap = "gapAfter" in page ? page.gapAfter ?? 0 : 0;
  if (width !== webtoonWidth || typeof height !== "number" || !Number.isInteger(height) ||
    height < 1 || height > maxSequenceHeight || typeof gap !== "number" || !Number.isInteger(gap) ||
    gap < 0 || gap > maxWebtoonGap || !Number.isInteger(limit) || limit < 1) {
    throw new Error("Dimensions de séquence invalides.");
  }
  const total = height + gap;
  // Équilibrer les tranches pour éviter un dernier fragment de quelques pixels.
  const count = Math.ceil(total / limit);
  return Array.from({ length: count }, (_, i) =>
    Math.round(total * (i + 1) / count) - Math.round(total * i / count));
}
