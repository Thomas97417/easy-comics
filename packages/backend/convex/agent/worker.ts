"use node";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { configured, discard } from "../files/storage";
import { storeDirectImage, storeRouterImage } from "../files/illustrations";
import type { FileId } from "../files/model";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction } from "../_generated/server";
import { contextSchema } from "../../agent/commands";
import { imageModels, type AgentProvider } from "../../agent/models";
import { simulatePlan } from "../../agent/validate";
import { continuityNotes } from "../../agent/continuity";
import { overlayNotes } from "../../agent/overlays";
import { pendingRetouch } from "../../agent/retouch";
import * as direct from "./direct";
import { checkPlan, planningInput, ProviderError } from "./generation";
import * as openrouter from "./openrouter";
import { planRequest, type PendingInput } from "./planner";
import type { StoryWriting } from "./storyTools";
import { references, retouchReferences } from "./references";
import { seal, unseal } from "./vault";

// A long exploration can outgrow a Convex document. Compress the private
// handoff before encryption without dropping tool results or splitting calls.
function pack(input: PendingInput) {
  const json = JSON.stringify(input);
  if (!("history" in input) || json.length < 16_384) return json;
  const compressed = "z:" + deflateRawSync(json).toString("base64");
  return compressed.length < json.length ? compressed : json;
}

function unpack(input: string): PendingInput {
  const json = input.startsWith("z:") ? inflateRawSync(Buffer.from(input.slice(2), "base64")).toString("utf8") : input;
  return JSON.parse(json);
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
        // Tool messages and rejected commands are private to the next worker.
        // Bind the encrypted hand-off to its owner, turn, provider and ticket.
        const scope = (step: number) => JSON.stringify([turn.ownerId, turn._id, step]);
        const pending = turn.pendingInput ? unpack(unseal(scope(ticket.step), turn.pendingInput, provider)) : undefined;
        const writing: StoryWriting | undefined = job.boards && {
          boards: job.boards, drafts: [...turn.storyProposals ?? []],
          lookup: turn.workspace?.chapters?.attach
            ? input => ctx.runQuery(internal.agent.storySeries.lookup, { id: turn._id, ...input })
            : undefined,
        };
        const result = await planRequest(
          key, turn, text, context, inputs,
          (progress) => ctx.runMutation(steps.progress, { ...ticket, ...progress }),
          job.suggestTitle, pending, writing,
        );
        const { operations, notes, title } = result;
        if ("pending" in result) {
          const pendingInput = seal(scope(ticket.step + 1), pack(result.pending), provider);
          await ctx.runMutation(steps.advance, { ...ticket, operations, next: {
            pendingInput, storyProposals: writing?.drafts.length ? writing.drafts : undefined,
          } });
          return;
        }
        const { plan, drawings } = checkPlan(result.plan, context);
        if (result.nextStep !== "finish") {
          const draft = { plan: JSON.stringify(plan), nextStep: result.nextStep, notes, title };
          await ctx.runMutation(steps.advance, { ...ticket, operations, next: { draft } });
          return;
        }
        const image = imageModels[turn.settings.imageModel as keyof typeof imageModels];
        const imagePrice = drawings.length && (image.provider === "openrouter" || image.provider === "trame")
          ? await openrouter.pricePerImage(image.model)
          : undefined;
        await ctx.runMutation(steps.complete, { ...ticket, plan: JSON.stringify(plan), notes, title, imagePrice });
        return;
      }
      imageCost = 0;
      if (!configured()) throw new ProviderError("Stockage des illustrations indisponible.", 0);
      const context = contextSchema.parse(JSON.parse(turn.context));
      const approved = simulatePlan(JSON.parse(turn.plan), context);
      const retouch = pendingRetouch(turn);
      const index = retouch ? retouch.image - 1 : turn.outputs.length;
      const drawing = { ...approved.drawings[index] };
      const inputs = retouch
        ? await retouchReferences(ctx, turn, approved.drawings, context.selection, index)
        : await references(ctx, turn, approved.drawings, context.selection);
      if (retouch) {
        drawing.edit = true;
        drawing.prompt = [
          ...continuityNotes(approved.drawings, index),
          "Corrige uniquement le raccord suivant dans le premier dessin. Conserve sa composition et son cadrage.",
          retouch.correction,
        ].join("\n");
      } else if (!drawing.edit) {
        drawing.prompt = [
          ...continuityNotes(approved.drawings, index), ...overlayNotes(approved, drawing.id), drawing.prompt,
        ].join("\n");
      }
      let storage: FileId;
      imageCost = undefined;
      if (provider === "openrouter" || provider === "trame") {
        const result = await openrouter.draw(key, turn, drawing, inputs);
        imageCost = result.cost;
        storage = await storeRouterImage(ctx, turn.ownerId, result.url);
      } else {
        storage = await storeDirectImage(ctx, turn.ownerId, direct.drawingRequest(key, turn, drawing, inputs));
      }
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
