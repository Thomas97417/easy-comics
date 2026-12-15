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
  comic: { title: string; pages: unknown[] };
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
export async function inspectComicFile(file: Blob) {
  if (file.size < 4 || file.size > maxComicFileSize) throw new Error("Taille du projet invalide.");
  const length = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0);
  const offset = 4 + length;
  if (length > maxManifestSize || offset > file.size) throw new Error("Projet illisible.");
  const manifest: unknown = JSON.parse(await file.slice(4, offset).text());
  if (!isManifest(manifest)) throw new Error("Projet illisible.");
  if (!manifest.comic.pages.length || manifest.comic.pages.length > maxComicPages) {
    throw new Error(`Le projet doit contenir entre 1 et ${maxComicPages} pages.`);
  }
  if (manifest.assets.reduce((end, image) => end + image.size, offset) !== file.size) {
    throw new Error("Fichiers image incomplets.");
  }
  return { manifest, offset };
}
