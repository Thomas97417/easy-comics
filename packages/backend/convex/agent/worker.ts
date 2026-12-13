"use node";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, type ActionCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { contextSchema } from "../../agent/commands";
import { validatePlan } from "../../agent/validate";
import { unseal } from "./vault";
import { draw, planRequest, ProviderError, type Reference } from "./openrouter";

async function references(ctx: ActionCtx, turn: Doc<"agentTurns">, editId?: string) {
  const inputs: { fileId: Id<"agentFiles">; label: string }[] = [];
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
    inputs.push({ fileId, label: page ? `Page de référence · ${page}` : "Pièce jointe" });
  }
  return Promise.all(
    inputs.map(async ({ fileId, label }): Promise<Reference> => {
      const storage = await ctx.runQuery(internal.agent.files.lookup, {
        ownerId: turn.ownerId,
        draftKey: turn.draftKey,
        fileId,
      });
      const blob = storage && (await ctx.storage.get(storage));
      if (!blob) throw new ProviderError("Une image de référence n’est plus disponible.");
      return {
        label,
        url: "data:" + blob.type + ";base64," + Buffer.from(await blob.arrayBuffer()).toString("base64"),
      };
    }),
  );
}

export const run = internalAction({
  args: { id: v.id("agentTurns"), step: v.number() },
  handler: async (ctx, ticket): Promise<void> => {
    const steps = internal.agent.steps;
    try {
      const job = await ctx.runMutation(steps.take, ticket);
      if (!job) return;
      const { turn, history, sealed } = job;
      const key = unseal(turn.ownerId, sealed);
      if (!turn.plan) {
        const response = await planRequest(key, turn, history, await references(ctx, turn));
        await ctx.runMutation(steps.complete, { ...ticket, ...response });
        return;
      }
      const { drawings } = validatePlan(JSON.parse(turn.plan), contextSchema.parse(JSON.parse(turn.context)));
      const drawing = drawings[turn.outputs.length];
      const inputs = await references(ctx, turn, drawing.edit ? drawing.id : undefined);
      const { blob, cost } = await draw(key, turn, drawing, inputs);
      const storage = await ctx.storage.store(blob);
      const saved = await ctx.runMutation(steps.complete, { ...ticket, storage, cost });
      if (!saved) await ctx.storage.delete(storage);
    } catch (error) {
      await ctx.runMutation(steps.fail, {
        ...ticket,
        error:
          error instanceof ProviderError
            ? error.message
            : "Génération interrompue. Vérifiez la connexion et les frais OpenRouter avant de reprendre.",
      });
    }
  },
});
