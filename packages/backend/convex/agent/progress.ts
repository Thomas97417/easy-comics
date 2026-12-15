"use node";
import { parsePartialJSON, type ChatMiddleware } from "@tanstack/ai";
import { maxPlanningCalls, providerForModel } from "../../agent/models";
import type { Doc } from "../_generated/dataModel";
import { ProviderError } from "./generation";

const maxTools = 8;
const actions = new Map([
  ["inspectPage", "Lecture de la planche"],
  ["inspectLayer", "Lecture du calque"],
  ["inspectSelection", "Vérification de la sélection"],
  ["getPagePreview", "Examen de la planche"],
  ["measureText", "Estimation de la place du texte"],
  ["validateLayout", "Vérification des chevauchements"],
  ["proposeChanges", "Vérification de la proposition"],
]);

type Progress = {
  partial: string;
  activity: string[];
  calls: number;
  tokens: number;
  spent: number;
  costKnown: boolean;
  usageCost?: number;
};
export type Publish = (progress: Progress) => Promise<boolean>;

export function trackPlanning(turn: Doc<"agentTurns">, publish: Publish): ChatMiddleware {
  const activity: string[] = [];
  let calls = 0;
  let priced = 0;
  let tokens = turn.tokens ?? 0;
  let spent = turn.spent;
  let toolCount = 0;
  let partial = "";
  let nextUpdate = 0;
  let updates = 0;

  const included = providerForModel(turn.settings.chatModel) === "trame";
  async function send(usageCost?: number) {
    const active = await publish({
      activity: [...activity], partial, calls: (turn.calls ?? 0) + calls,
      spent: included ? turn.spent : spent, tokens, costKnown: turn.costKnown && (included || priced === calls),
      usageCost: included ? usageCost : undefined,
    });
    if (!active) throw new ProviderError("Demande interrompue.");
  }

  return {
    name: "atelier",
    async onConfig(ctx) {
      if (ctx.phase !== "beforeModel") return;
      if (++calls > maxPlanningCalls) throw new ProviderError("Limite de conversation atteinte.");
      partial = "";
      // Recheck the ticket before each paid call, including after local tools.
      await send();
      if (calls === maxPlanningCalls || toolCount >= maxTools) return { toolChoice: "none" };
    },
    onBeforeToolCall() {
      if (++toolCount > maxTools) return { type: "skip", result: { error: "Limite atteinte, fournis le plan final." } };
    },
    onAfterToolCall(_, { toolName, ok, result }) {
      const label = actions.get(toolName);
      if (!label || activity.length >= maxTools) return;
      const issue = !ok || (result && typeof result === "object" &&
        ("error" in result || ("valid" in result && !result.valid)));
      activity.push(issue ? label + " · à revoir" : label);
    },
    async onChunk(ctx, chunk) {
      // Only display the assistant's public message. Commands, arguments and
      // reasoning never reach the panel before validation.
      if (chunk.type !== "TEXT_MESSAGE_CONTENT" || Date.now() < nextUpdate || updates >= 30) return;
      const draft = parsePartialJSON(ctx.accumulatedContent);
      if (typeof draft?.message !== "string") return;
      nextUpdate = Date.now() + 450;
      if (partial === draft.message) return;
      partial = draft.message.slice(0, 4000);
      updates++;
      await send();
    },
    async onUsage(_, usage) {
      if (typeof usage.cost === "number" && Number.isFinite(usage.cost)) {
        spent += usage.cost;
        priced++;
      }
      tokens += usage.totalTokens ?? 0;
      await send(usage.cost);
    },
  };
}
