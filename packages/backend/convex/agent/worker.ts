"use node";
import { configured, discard, storeFile } from "../files/storage";
import { storeRouterImage } from "../files/illustrations";
import { folders } from "../files/paths";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction } from "../_generated/server";
import { contextSchema } from "../../agent/commands";
import { imageModels, type AgentProvider } from "../../agent/models";
import { validatePlan } from "../../agent/validate";
import * as direct from "./direct";
import { checkPlan, imageBlob, planningInput, ProviderError } from "./generation";
import * as openrouter from "./openrouter";
import { planRequest } from "./planner";
import { references } from "./references";
import { separateMetadata } from "./planSchema";
import { unseal } from "./vault";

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
        const inputs = await references(ctx, turn, provider);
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
      if (!configured()) throw new ProviderError("Stockage des illustrations indisponible.", 0);
      const { drawings } = validatePlan(JSON.parse(turn.plan), contextSchema.parse(JSON.parse(turn.context)));
      const drawing = drawings[turn.outputs.length];
      const inputs = await references(ctx, turn, provider, drawing.edit ? drawing.id : undefined);
      const transport = provider === "openrouter" || provider === "trame" ? openrouter : direct;
      imageCost = undefined;
      const result = await transport.draw(key, turn, drawing, inputs);
      imageCost = result.cost;
      const storage = "url" in result
        ? await storeRouterImage(ctx, turn.ownerId, result.url)
        : await storeFile(ctx, imageBlob(result.base64), folders.agent(turn.ownerId));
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
