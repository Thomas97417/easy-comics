"use node";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, type ActionCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { contextSchema } from "../../agent/commands";
import { providerForModel, type AgentProvider } from "../../agent/models";
import { mentionedPages } from "../../agent/narrative";
import { validatePlan } from "../../agent/validate";
import * as direct from "./direct";
import { checkPlan, imageBlob, planningInput, ProviderError, type Reference } from "./generation";
import * as openrouter from "./openrouter";
import { planRequest } from "./planner";
import { separateMemory } from "./planSchema";
import { unseal } from "./vault";

async function references(ctx: ActionCtx, turn: Doc<"agentTurns">, editId?: string) {
  const inputs: { fileId: Id<"agentFiles">; label: string; page?: boolean }[] = [];
  for (const source of turn.sources) {
    if (!turn.plan || editId === source.layerId)
      inputs.push({ fileId: source.file, label: "Calque " + source.layerId });
  }
  for (const card of turn.cards) {
    if (card.image) inputs.push({ fileId: card.image, label: card.name });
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
    const mentioned = mentionedPages(turn.text);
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
    if (input.page && !turn.plan && !turn.openRouterCompatibility && story.length) input.label += ` · getPagePreview ${++number}`;
  }
  return Promise.all(
    inputs.map(async ({ fileId, label, page }): Promise<Reference> => {
      const storage = await ctx.runQuery(internal.agent.files.lookup, {
        ownerId: turn.ownerId,
        draftKey: turn.draftKey,
        fileId,
      });
      const blob = storage && (await ctx.storage.get(storage));
      if (!blob) throw new ProviderError("Une image de référence n’est plus disponible.");
      return {
        label,
        page,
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
      const key = unseal(turn.ownerId, sealed, provider);
      if (!turn.plan) {
        const { context, text } = planningInput(turn, history);
        const inputs = await references(ctx, turn);
        const response = await planRequest(key, turn, text, context, inputs, (progress) =>
          ctx.runMutation(steps.progress, { ...ticket, ...progress }),
        );
        const { content, notes } = separateMemory(response);
        const { plan, drawings } = checkPlan(content, context, turn);
        const imageModel = turn.settings.imageModel;
        const imagePrice = drawings.length && providerForModel(imageModel) === "openrouter"
          ? await openrouter.pricePerImage(imageModel)
          : undefined;
        await ctx.runMutation(steps.complete, { ...ticket, plan: JSON.stringify(plan), notes, imagePrice });
        return;
      }
      const { drawings } = validatePlan(JSON.parse(turn.plan), contextSchema.parse(JSON.parse(turn.context)));
      const drawing = drawings[turn.outputs.length];
      const inputs = await references(ctx, turn, drawing.edit ? drawing.id : undefined);
      const transport = provider === "openrouter" ? openrouter : direct;
      const result = await transport.draw(key, turn, drawing, inputs);
      imageCost = result.cost;
      const storage = await ctx.storage.store(imageBlob(result.base64));
      const saved = await ctx.runMutation(steps.complete, { ...ticket, storage, cost: imageCost });
      if (!saved) await ctx.storage.delete(storage);
    } catch (error) {
      await ctx.runMutation(steps.fail, {
        ...ticket,
        openRouterBadRequest: provider === "openrouter" && error instanceof ProviderError && error.status === 400,
        imageCost: imageCost ?? (error instanceof ProviderError ? error.cost : undefined),
        error:
          error instanceof ProviderError
            ? error.message
            : provider === "openrouter"
              ? "Génération interrompue. Vérifiez la connexion et les frais OpenRouter avant de reprendre."
              : direct.directError(provider, error),
      });
    }
  },
});
