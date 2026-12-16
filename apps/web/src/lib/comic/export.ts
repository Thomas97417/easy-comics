import { sequenceSlices } from "@my-better-t-app/backend/comic-file";
import type { Comic, ComicPage } from "./model";
import { paintPage, preparePage } from "./paint";

export type ExportFormat = "png" | "jpg" | "pdf" | "zip";

export async function pageImage(
  page: ComicPage,
  type: "image/png" | "image/jpeg",
  options?: { maxSide: number; quality: number },
  top = 0, height = page.height,
) {
  await preparePage(page);
  const canvas = document.createElement("canvas");
  const scale = options ? Math.min(1, options.maxSide / Math.max(page.width, height)) : 1;
  canvas.width = Math.max(1, Math.round(page.width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  if (!paintPage(canvas, page, top, height)) throw new Error("Canevas indisponible");
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob?.type === type) resolve(blob);
        else reject(new Error("Format d’image indisponible"));
      },
      type,
      options?.quality ?? 0.96,
    );
  });
}

export async function* episodeImages(page: ComicPage, limit?: number) {
  let top = 0;
  for (const height of sequenceSlices(page, limit)) {
    yield await pageImage(page, "image/jpeg", { maxSide: 4000, quality: 0.94 }, top, height);
    top += height;
  }
}

export async function episodeZip(comic: Comic, limit?: number) {
  const { zipSync } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  let index = 0;
  for (const page of comic.pages) {
    for await (const image of episodeImages(page, limit)) {
      files[`chapitre-${String(++index).padStart(3, "0")}.jpg`] = new Uint8Array(await image.arrayBuffer());
    }
  }
  return new Blob([Uint8Array.from(zipSync(files, { level: 0 }))], { type: "application/zip" });
}

async function comicPdf(comic: Comic) {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.setTitle(comic.title);
  for (const page of comic.pages) {
    const image = await pageImage(page, "image/jpeg");
    const embedded = await pdf.embedJpg(await image.arrayBuffer());
    const width = page.width * 0.75;
    const height = page.height * 0.75;
    pdf.addPage([width, height]).drawImage(embedded, { x: 0, y: 0, width, height });
  }
  return new Blob([Uint8Array.from(await pdf.save())], { type: "application/pdf" });
}

export async function exportComic(comic: Comic, page: ComicPage, format: ExportFormat, limit?: number) {
  const blob = format === "zip" ? await episodeZip(comic, limit) :
    format === "pdf"
      ? await comicPdf(comic)
      : await pageImage(page, format === "png" ? "image/png" : "image/jpeg");
  const title = format === "pdf" || format === "zip" ? comic.title : `${comic.title} – ${page.name}`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")}.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
