"use node";
import { requestWithAnnotations } from "../../agent/annotations";
import { drawingCards, visualContinuity } from "../../agent/continuity";
import { continuationPage, mentionedPages } from "../../agent/narrative";
import type { Drawing } from "../../agent/validate";
import { maxDrawingReferences } from "../../storage/directRequest";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { ActionCtx } from "../_generated/server";
import { resolveFile } from "../files/storage";
import { ProviderError, visualReferences, type Reference } from "./generation";

type Input = { fileId: Id<"agentFiles">; label: string; page?: boolean; size?: number; draftKey?: string };

export async function reference(ctx: ActionCtx, turn: Doc<"agentTurns">,
  { fileId, label, page, size, draftKey }: Input): Promise<Reference> {
  const source = await ctx.runQuery(internal.agent.files.reference, {
    ownerId: turn.ownerId, draftKey: draftKey ?? turn.draftKey, fileId, size,
  });
  if (!source) throw new ProviderError("Une image de référence n’est plus disponible.");
  return {
    label, page, file: page ? fileId : undefined, url: source.url, mimeType: source.mimeType,
    zoom: page ? crop => resolveFile(ctx, source.storage, { size: 768, crop }) : undefined,
  };
}

export function referenceInputs(
  turn: Doc<"agentTurns">, drawings?: Drawing[], selection: string[] = [], index = turn.outputs.length, flagged?: ReadonlySet<number>,
) {
  const drawing = drawings?.[index];
  const inputs: Input[] = [];
  for (const source of turn.sources) {
    if (!drawing || (drawing.edit && drawing.id === source.layerId))
      inputs.push({ fileId: source.file, label: "Calque " + source.layerId });
  }
  if (!drawing) {
    for (const { file, index } of turn.annotationImages ?? []) {
      inputs.push({ fileId: file, label: `Référence pour annotations[${index}]`, size: turn.annotations?.[index]?.studio ? undefined : 1200 });
    }
  }
  const cards = drawing ? drawingCards(turn.cards, drawing) : turn.cards;
  for (const card of cards) {
    if (card.image) inputs.push({ fileId: card.image, label: card.name, draftKey: card.imageDraftKey });
  }
  const manual = visualReferences(turn, selection);
  const assigned = drawing?.continuity?.references;
  for (const [i, input] of manual.entries()) {
    const match = assigned?.find(ref => ref.number === i + 1);
    if (match) inputs.push({ ...input, label: input.label + " · " + match.role });
    else if (!assigned && i < turn.attachments.length) inputs.push(input);
  }
  if (drawings && drawing) {
    for (const anchor of visualContinuity(drawings, index, flagged)) {
      const fileId = turn.outputs[anchor.index];
      if (!fileId || inputs.some(input => input.fileId === fileId)) continue;
      inputs.push({ fileId, label: `Illustration ${anchor.index + 1} · reprendre ${anchor.label}` });
    }
  }
  // The planner can pick only previews already present in this turn's snapshot.
  const story = turn.narrative?.filter((p) => p.preview) ?? [];
  let pages = story;
  if (drawing) {
    const mentioned = mentionedPages(requestWithAnnotations(turn.text, turn.annotations));
    const selected = drawing.continuity?.pages;
    const start = continuationPage(turn.operations);
    const prior = start ? story.filter(p => p.page <= start) : story;
    pages = drawing.edit ? [] : selected ? story.filter(p => selected.includes(p.page)) :
      inputs.some(input => input.page) ? [] : prior.filter(({ page }, i) => i === prior.length - 1 || mentioned.has(page)).slice(-2);
  }
  for (const { page, preview } of pages) {
    if (!preview || inputs.some(({ fileId }) => fileId === preview)) continue;
    inputs.push({ fileId: preview, page: true, label: `Mémoire narrative · page ${page}` });
  }
  let number = 0;
  for (const input of inputs) {
    if (input.page && !drawing && story.length) input.label += ` · getPagePreview ${++number}`;
  }
  return drawing ? inputs.slice(0, maxDrawingReferences) : inputs;
}

// Review the actual inputs used for these shots. Don't re-send originals supplied
// only for retouching, or duplicate outputs already included in the visual review.
export function reviewInputs(turn: Doc<"agentTurns">, drawings: Drawing[], selection: string[]) {
  const found = new Map<string, Input>();
  const excluded = new Set([...turn.outputs, ...turn.sources.map(source => source.file)]);
  const shots = drawings.map((drawing, index) => drawing.edit ? [] :
    referenceInputs(turn, drawings, selection, index).filter(input => !excluded.has(input.fileId)));
  // Give later characters and locations a chance even if the opening shot
  // has many visual models. Associate each model with its actual shots.
  const limit = 4;
  for (let rank = 0; rank < limit && found.size < limit; rank++) {
    for (const inputs of shots) {
      const input = inputs[rank];
      if (input && !found.has(input.fileId)) found.set(input.fileId, input);
      if (found.size === limit) break;
    }
  }
  return [...found.values()].map(input => {
    const ids = shots.flatMap((refs, i) => refs.some(ref => ref.fileId === input.fileId) ? [drawings[i].id] : []);
    return { ...input, label: "Modèle visuel · " + input.label + " · pour " + ids.join(", "), size: 768 };
  });
}

export async function references(ctx: ActionCtx, turn: Doc<"agentTurns">, drawings?: Drawing[], selection?: string[]) {
  const inputs = referenceInputs(turn, drawings, selection);
  return Promise.all(inputs.map(input => reference(ctx, turn, input)));
}

export async function retouchReferences(
  ctx: ActionCtx, turn: Doc<"agentTurns">, drawings: Drawing[], selection: string[], index: number,
) {
  // Later shots are now available too. Do not copy a drift from another flagged image.
  const flagged = new Set(turn.direction?.issues?.map(issue => issue.image - 1));
  const source = turn.outputs[index];
  const inputs = referenceInputs(turn, drawings, selection, index, flagged);
  const ordered = [{ fileId: source, label: "Dessin à corriger" }, ...inputs.filter(input => input.fileId !== source)];
  return Promise.all(ordered.slice(0, maxDrawingReferences).map(input => reference(ctx, turn, input)));
}
