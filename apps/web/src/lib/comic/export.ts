import { sequenceSlices } from "@my-better-t-app/backend/comic-file";
import type { Comic, ComicPage } from "./model";
import { paintPage, preparePage } from "./paint";
import { pageSpread, rightToLeft, type PageSpread } from "./spreads";

export type ExportFormat = "png" | "jpg" | "pdf" | "zip" | "spread" | "comic";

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
  return encodeImage(canvas, type, options?.quality);
}

function encodeImage(canvas: HTMLCanvasElement, type: string, quality = 0.96) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob?.type === type) resolve(blob);
        else reject(new Error("Format d’image indisponible"));
      },
      type,
      quality,
    );
  });
}

export async function spreadImage({ left, right, width, height }: PageSpread) {
  const output = document.createElement("canvas");
  output.width = width;
  output.height = height;
  const context = output.getContext("2d");
  if (!context) throw new Error("Canevas indisponible");
  const sheet = document.createElement("canvas");
  for (const page of [left, right]) {
    await preparePage(page);
    sheet.width = page.width;
    sheet.height = page.height;
    if (!paintPage(sheet, page)) throw new Error("Canevas indisponible");
    context.drawImage(sheet, page === left ? 0 : left.width, 0);
  }
  return encodeImage(output, "image/png");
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

export async function comicPdf(comic: Comic, spreadMode: boolean) {
  const { PDFDocument, PDFName, ReadingDirection } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.setTitle(comic.title);
  const rtl = rightToLeft(comic);
  if (rtl) pdf.catalog.getOrCreateViewerPreferences().setReadingDirection(ReadingDirection.R2L);
  if (spreadMode && comic.pages.length > 1) {
    const firstOnRight = !!comic.firstPageAlone !== rtl;
    pdf.catalog.set(PDFName.of("PageLayout"), PDFName.of(firstOnRight ? "TwoPageRight" : "TwoPageLeft"));
  }
  for (const page of comic.pages) {
    const image = await pageImage(page, "image/jpeg");
    const embedded = await pdf.embedJpg(await image.arrayBuffer());
    const width = page.width * 0.75;
    const height = page.height * 0.75;
    pdf.addPage([width, height]).drawImage(embedded, { x: 0, y: 0, width, height });
  }
  return new Blob([Uint8Array.from(await pdf.save())], { type: "application/pdf" });
}

export async function exportComic(comic: Comic, page: ComicPage, format: ExportFormat, options: { limit?: number; spreadMode?: boolean } = {}) {
  let title = comic.title;
  let blob: Blob;
  if (format === "comic") {
    const { encodeComicFile } = await import("./project-file");
    blob = encodeComicFile({ ...comic, targetSeries: undefined });
  } else if (format === "spread") {
    const pair = pageSpread(comic, page.id);
    if (!pair) throw new Error("Double page indisponible");
    blob = await spreadImage(pair);
    title += ` – ${pair.left.name} + ${pair.right.name}`;
  } else if (format === "pdf") {
    blob = await comicPdf(comic, !!options.spreadMode);
  } else if (format === "zip") {
    blob = await episodeZip(comic, options.limit);
  } else {
    blob = await pageImage(page, format === "png" ? "image/png" : "image/jpeg");
    title += ` – ${page.name}`;
  }
  downloadBlob(blob, title, format === "spread" ? "png" : format);
}

export function downloadBlob(blob: Blob, title: string, extension: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")}.${extension}`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
