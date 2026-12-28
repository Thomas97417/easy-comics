"use node";
import { chat, type AgentLoopStrategy, type FinishInfo, type ImagePart, type ModelMessage, type TextPart } from "@tanstack/ai";
import { createGeminiChat } from "@tanstack/ai-gemini";
import { createOpenaiChat } from "@tanstack/ai-openai";
import { createOpenRouterText } from "@tanstack/ai-openrouter";
import { isStoryProposal } from "../../agent/activity";
import { chatModels } from "../../agent/models";
import type { Doc } from "../_generated/dataModel";
import { geminiConfig, openaiConfig } from "./direct";
import { PlanFormatError, planTokenLimit, ProviderError, providerTimeout, UnreadablePlanError } from "./generation";
import { readRouterPlan } from "./openrouter";
import { openRouterError } from "./routerErrors";
import { ToolRound, type startPlanning } from "./progress";
import type { studioTools } from "./tools";

export async function requestModel(
  key: string, turn: Doc<"agentTurns">, parts: (TextPart | ImagePart)[], systemPrompts: string[],
  outputSchema: Record<string, unknown>, tracker: ReturnType<typeof startPlanning>["middleware"],
  tools?: ReturnType<typeof studioTools>, history: ModelMessage[] = [],
) {
  const model = chatModels[turn.settings.chatModel as keyof typeof chatModels];
  const router = model.provider === "openrouter" || model.provider === "trame";
  const messages: ModelMessage[] = [{ role: "user", content: parts }, ...history];
  const middleware = [tracker];
  let completion: FinishInfo | undefined;
  if (router) {
    // Vertex rejects response_format + tools (400 INVALID_ARGUMENT), even though
    // AI Studio accepts them for the same OpenRouter model. Keep outputSchema off
    // tool-enabled requests. Independent composition passes can use JSON mode.
    systemPrompts.push(
      "Pour la réponse finale, fournis uniquement un objet JSON conforme à ce schéma, dans l’ordre des champs, sans Markdown.\n" +
        JSON.stringify(outputSchema),
    );
    middleware.push({ name: "openrouter-plan", onFinish(_, result) { completion = result; } });
  }
  const abortController = new AbortController();
  let httpStatus: number | undefined;
  let routerError: ProviderError | undefined;
  // Keep the SDK's real tool results and provider metadata, but let Convex
  // schedule the next paid turn. Rebuild the original input with fresh URLs.
  let followUp: ToolRound | undefined;
  let completed = false;
  const agentLoopStrategy: AgentLoopStrategy = state => {
    completed = state.finishReason === "stop";
    if (tools && state.lastTurnToolCallCount > 0 &&
        state.finishReason !== "length" && state.finishReason !== "content_filter") {
      followUp = new ToolRound(state.messages.slice(1 + history.length));
    }
    return false;
  };
  const options = {
    messages, threadId: turn._id, stream: true as const, debug: false, abortController,
    // The adapters can drop the HTTP status when parsing a provider error.
    wrapFetch: (next: typeof fetch) => async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await next(input, init);
      httpStatus = response.ok ? undefined : response.status;
      if (router && httpStatus === 400) {
        const detail = await response.clone().text().catch(() => "");
        routerError = openRouterError(httpStatus, undefined, detail);
      }
      return response;
    },
    systemPrompts, middleware,
    tools, agentLoopStrategy,
  };
  const timeout = setTimeout(() => abortController.abort(), providerTimeout);
  try {
    const stream = router
      ? chat({
          ...options,
          // Hydrogen is available on OpenRouter but missing from the adapter's generated model list.
          adapter: createOpenRouterText(model.model as Parameters<typeof createOpenRouterText>[0], key, {
            appTitle: "Trame", timeoutMs: providerTimeout, retryConfig: { strategy: "none" },
          }),
          modelOptions: { maxCompletionTokens: planTokenLimit, ...(!tools && { responseFormat: { type: "json_object" as const } }) },
        })
      : model.provider === "gemini"
        ? chat({
            ...options,
            outputSchema,
            adapter: createGeminiChat(model.model, key, geminiConfig),
            modelOptions: { maxOutputTokens: planTokenLimit },
          })
        : chat({
            ...options,
            outputSchema,
            adapter: createOpenaiChat(model.model, key, openaiConfig),
            modelOptions: { store: false, max_output_tokens: planTokenLimit },
          });

    let plan: unknown;
    for await (const event of stream) {
      if (event.type === "CUSTOM" && event.name === "structured-output.complete") plan = event.value.object;
      if (event.type === "RUN_ERROR") {
        // Native structured output expects a final JSON answer even when
        // the SDK loop ended on a tool result. This turn has no answer yet.
        if (followUp && String(event.code).startsWith("structured-output")) continue;
        if (routerError) throw routerError;
        if (completed && event.code === "structured-output-parse-failed")
          throw new UnreadablePlanError("Réponse JSON illisible ou incomplète. Réessayez la demande.");
        if (String(event.code).startsWith("structured-output")) throw new PlanFormatError("Réponse incomplète. Le modèle n’a pas fourni une proposition valide.");
        const status = httpStatus ?? Number(event.code);
        if (router && status) {
          throw openRouterError(status, undefined, JSON.stringify(event.rawEvent ?? event.message));
        }
        throw Object.assign(new Error(event.message), { code: event.code, status });
      }
    }
    abortController.signal.throwIfAborted();
    if (followUp) return followUp;
    if (completion) {
      const verified = !!tools && !!turn.storyProposals?.length && !turn.operations?.some(op =>
        isStoryProposal(op.tool) && op.status === "review");
      plan = readRouterPlan(completion, verified);
    }
    if (plan === undefined) throw new ProviderError("Demande interrompue. Vérifiez la facturation avant de reprendre.");
    return plan;
  } catch (error) {
    if (abortController.signal.aborted) throw new ProviderError("Délai de réponse du modèle dépassé. Vérifiez votre consommation avant de reprendre.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
