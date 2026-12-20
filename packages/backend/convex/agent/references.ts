"use node";
import sharp from "sharp";
import { requestWithAnnotations } from "../../agent/annotations";
import type { AgentProvider } from "../../agent/models";
import { mentionedPages } from "../../agent/narrative";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { ActionCtx } from "../_generated/server";
import { readFile, resolveFile } from "../files/storage";
import { ProviderError, type Reference } from "./generation";

type Input = { fileId: Id<"agentFiles">; label: string; page?: boolean; size?: number; draftKey?: string };

export async function reference(ctx: ActionCtx, turn: Doc<"agentTurns">, provider: AgentProvider,
  { fileId, label, page, size, draftKey }: Input): Promise<Reference> {
  const storage = await ctx.runQuery(internal.agent.files.lookup, {
    ownerId: turn.ownerId, draftKey: draftKey ?? turn.draftKey, fileId,
  });
  const unavailable = new ProviderError("Une image de référence n’est plus disponible.");
  if (!storage) throw unavailable;
  const details = { label, page, file: page ? fileId : undefined };
  if (provider === "openrouter" || provider === "trame") {
    const url = await resolveFile(ctx, storage, size ? { size } : undefined);
    if (!url) throw unavailable;
    return { ...details, url, zoom: page ? crop => resolveFile(ctx, storage, { size: 768, crop }) : undefined };
  }
  const blob = await readFile(ctx, storage);
  if (!blob) throw unavailable;
  const bytes = Buffer.from(await blob.arrayBuffer());
  if (!size) return { ...details, mimeType: blob.type, base64: bytes.toString("base64") };
  const jpeg = await sharp(bytes, { limitInputPixels: 40_000_000 })
    .rotate().resize(size, size, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer();
  return { ...details, mimeType: "image/jpeg", base64: jpeg.toString("base64") };
}

export async function references(ctx: ActionCtx, turn: Doc<"agentTurns">, provider: AgentProvider, editId?: string) {
  const inputs: Input[] = [];
  for (const source of turn.sources) {
    if (!turn.plan || editId === source.layerId)
      inputs.push({ fileId: source.file, label: "Calque " + source.layerId });
  }
  if (!turn.plan) {
    for (const { file, index } of turn.annotationImages ?? []) {
      inputs.push({ fileId: file, label: `Référence pour annotations[${index}]`, size: turn.annotations?.[index]?.studio ? undefined : 1200 });
    }
  }
  for (const card of turn.cards) {
    if (card.image) inputs.push({ fileId: card.image, label: card.name, draftKey: card.imageDraftKey });
  }
  const pageNames = new Map(turn.referencePages?.map(({ file, name }) => [file, name]));
  for (const fileId of turn.attachments) {
    const page = pageNames.get(fileId);
    inputs.push({ fileId, page: !!page, label: page ? `Page de référence · ${page}` : "Pièce jointe" });
  }
  // New drawings use the latest illustrated page and at most one explicit callback.
  // Manual page references and edits retain their original inputs.
  const story = turn.narrative?.filter((p) => p.preview) ?? [];
  let pages = story;
  if (turn.plan) {
    const mentioned = mentionedPages(requestWithAnnotations(turn.text, turn.annotations));
    pages = editId || pageNames.size ? [] : story
      .filter(({ page }, i) => i === story.length - 1 || mentioned.has(page))
      .slice(-2);
  }
  for (const { page, preview } of pages) {
    if (!preview || inputs.some(({ fileId }) => fileId === preview)) continue;
    inputs.push({ fileId: preview, page: true, label: `Mémoire narrative · page ${page}` });
  }
  let number = 0;
  for (const input of inputs) {
    if (input.page && !turn.plan && story.length) input.label += ` · getPagePreview ${++number}`;
  }
  return Promise.all(inputs.map(input => reference(ctx, turn, provider, input)));
}
