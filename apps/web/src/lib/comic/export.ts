import type { Comic, ComicPage } from "./model";
import { paintPage, preparePage } from "./paint";

export type ExportFormat = "png" | "jpg" | "pdf";

export async function pageImage(
  page: ComicPage,
  type: "image/png" | "image/jpeg",
  options?: { maxSide: number; quality: number },
) {
  await preparePage(page);
  const canvas = document.createElement("canvas");
  const scale = options ? Math.min(1, options.maxSide / Math.max(page.width, page.height)) : 1;
  canvas.width = Math.max(1, Math.round(page.width * scale));
  canvas.height = Math.max(1, Math.round(page.height * scale));
  if (!paintPage(canvas, page)) throw new Error("Canevas indisponible");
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

export async function exportComic(comic: Comic, page: ComicPage, format: ExportFormat) {
  const blob =
    format === "pdf"
      ? await comicPdf(comic)
      : await pageImage(page, format === "png" ? "image/png" : "image/jpeg");
  const title = format === "pdf" ? comic.title : `${comic.title} – ${page.name}`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")}.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
