import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import type { AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { request, uploadFiles } from "../transfer";
import { loadImage } from "../images";
import { layerLocation } from "../layer-stack";
import type { ComicPage } from "../model";

export type FileId = Id<"agentFiles">;

const maxReferenceBytes = 1024 * 1024;

async function resized(source: Blob | string, maxSide: number, quality: number) {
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

export async function uploadJpeg(draftKey: string, body: Blob): Promise<FileId> {
  const uploads = await uploadFiles("agent", [body]);
  const response = await request("/comics/agent", { draftKey, upload: uploads[0] },
    { method: "POST" });
  return (await response.json()).id;
}

export async function uploadReference(draftKey: string, source: Blob | string): Promise<FileId> {
  const image = await resized(source, 1200, 0.87);
  return uploadJpeg(draftKey, image.size > maxReferenceBytes ? await resized(source, 960, 0.78) : image);
}

export async function uploadRetouches(draftKey: string, pages: ComicPage[], plan: AgentPlan, attached: string[] = []) {
  const sources: { layerId: string; file: FileId }[] = [];
  for (const command of plan.commands) {
    if (command.tool !== "editImage" || attached.includes(command.id)) continue;
    const page = pages.find((item) => item.id === command.pageId);
    const location = page && layerLocation(page.layers, command.id);
    if (!location || location.entry.kind !== "image" || location.entry.locked || location.ancestors.some((a) => a.locked))
      throw new Error("L’image à retoucher est verrouillée ou indisponible.");
    sources.push({ layerId: command.id, file: await uploadReference(draftKey, location.entry.source) });
  }
  return sources;
}

export async function pageReference(page: ComicPage) {
  const { pageImage } = await import("../export");
  const image = await pageImage(page, "image/jpeg", { maxSide: 1200, quality: 0.87 }).catch((cause) => {
    throw new Error(`Impossible de préparer la page « ${page.name} » comme référence.`, { cause });
  });
  return image.size > maxReferenceBytes ? resized(image, 960, 0.78) : image;
}

export async function uploadPageReference(draftKey: string, page: ComicPage): Promise<FileId> {
  return uploadJpeg(draftKey, await pageReference(page));
}

export async function fetchImage(draftKey: string, fileId: FileId, signal?: AbortSignal) {
  const response = await request("/comics/agent", { draftKey, fileId }, { signal });
  return response.blob();
}
export async function drawingBlob(draftKey: string, fileId: FileId, signal?: AbortSignal) {
  const blob = await fetchImage(draftKey, fileId, signal);
  await loadImage(blob);
  return blob.size > 2 * 1024 * 1024 ? resized(blob, 2048, 0.94) : blob;
}
