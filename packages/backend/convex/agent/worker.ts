"use node";
import { discard, readFile, storeFile } from "../files/storage";
import { folders } from "../files/paths";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, type ActionCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { requestWithAnnotations } from "../../agent/annotations";
import { contextSchema } from "../../agent/commands";
import { imageModels, type AgentProvider } from "../../agent/models";
import { mentionedPages } from "../../agent/narrative";
import { validatePlan } from "../../agent/validate";
import * as direct from "./direct";
import { checkPlan, imageBlob, planningInput, previewReference, ProviderError, type Reference } from "./generation";
import * as openrouter from "./openrouter";
import { planRequest } from "./planner";
import { separateMetadata } from "./planSchema";
import { unseal } from "./vault";

async function references(ctx: ActionCtx, turn: Doc<"agentTurns">, editId?: string) {
  const inputs: { fileId: Id<"agentFiles">; label: string; page?: boolean; resize?: boolean; draftKey?: string }[] = [];
  for (const source of turn.sources) {
    if (!turn.plan || editId === source.layerId)
      inputs.push({ fileId: source.file, label: "Calque " + source.layerId });
  }
  if (!turn.plan) {
    for (const { file, index } of turn.annotationImages ?? []) {
      inputs.push({ fileId: file, label: `Référence pour annotations[${index}]`, resize: !turn.annotations?.[index]?.studio });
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
  return Promise.all(
    inputs.map(async ({ fileId, label, page, resize, draftKey }): Promise<Reference> => {
      const storage = await ctx.runQuery(internal.agent.files.lookup, {
        ownerId: turn.ownerId,
        draftKey: draftKey ?? turn.draftKey,
        fileId,
      });
      const blob = storage && (await readFile(ctx, storage));
      if (!blob) throw new ProviderError("Une image de référence n’est plus disponible.");
      if (resize) return previewReference(blob, label, 1200);
      return {
        label,
        page,
        file: page ? fileId : undefined,
        mimeType: blob.type,
        base64: Buffer.from(await blob.arrayBuffer()).toString("base64"),
      };
    }),
  );
}

export const run = internalAction({
  args: { id: v.id("agentTurns"), step: v.number() },
  handler: async (ctx, ticket): Promise<void> => {
    const steps = internal.agent.steps;
    let provider: AgentProvider = "openrouter";
    let imageCost: number | undefined;
    try {
      const job = await ctx.runMutation(steps.take, ticket);
      if (!job) return;
      const { turn, history, sealed } = job;
      provider = job.provider;
      const key = provider === "trame" ? process.env.TRAME_OPENROUTER_KEY : unseal(turn.ownerId, sealed!, provider);
      if (!key) throw new ProviderError("L’IA de Trame est temporairement indisponible.", 0);
      if (!turn.plan) {
        const { context, text } = planningInput(turn, history);
        const inputs = await references(ctx, turn);
        const response = await planRequest(
          key, turn, text, context, inputs,
          (progress) => ctx.runMutation(steps.progress, { ...ticket, ...progress }),
          job.suggestTitle,
        );
        const { content, notes, title } = separateMetadata(response);
        const { plan, drawings } = checkPlan(content, context);
        const image = imageModels[turn.settings.imageModel as keyof typeof imageModels];
        const imagePrice = drawings.length && (image.provider === "openrouter" || image.provider === "trame")
          ? await openrouter.pricePerImage(image.model)
          : undefined;
        await ctx.runMutation(steps.complete, { ...ticket, plan: JSON.stringify(plan), notes, title, imagePrice });
        return;
      }
      imageCost = 0;
      const { drawings } = validatePlan(JSON.parse(turn.plan), contextSchema.parse(JSON.parse(turn.context)));
      const drawing = drawings[turn.outputs.length];
      const inputs = await references(ctx, turn, drawing.edit ? drawing.id : undefined);
      const transport = provider === "openrouter" || provider === "trame" ? openrouter : direct;
      imageCost = undefined;
      const result = await transport.draw(key, turn, drawing, inputs);
      imageCost = result.cost;
      const storage = await storeFile(ctx, imageBlob(result.base64), folders.agent(turn.ownerId));
      const saved = await ctx.runMutation(steps.complete, { ...ticket, storage, cost: imageCost });
      if (!saved) await discard(ctx, storage);
    } catch (error) {
      await ctx.runMutation(steps.fail, {
        ...ticket,
        imageCost: imageCost ?? (error instanceof ProviderError ? error.cost : undefined) ??
          (provider === "trame" && error instanceof ProviderError && error.status && error.status < 500 ? 0 : undefined),
        error: provider === "trame"
          ? trameError(error)
          : error instanceof ProviderError
            ? error.message
            : provider === "openrouter"
              ? "Génération interrompue. Vérifiez la connexion et les frais OpenRouter avant de reprendre."
              : direct.directError(provider, error),
      });
    }
  },
});

function trameError(error: unknown) {
  if (error instanceof ProviderError && !error.status && !error.message.includes("facturation")) return error.message;
  if (error instanceof ProviderError && error.status === 403) return "Demande refusée. Vérifiez le contenu envoyé.";
  return "Trame n’a pas pu terminer cette génération. Réessayez ou choisissez un autre modèle.";
}
