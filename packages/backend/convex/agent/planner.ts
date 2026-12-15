"use node";
import { chat, maxIterations, type ImagePart, type ModelMessage, type TextPart } from "@tanstack/ai";
import { createGeminiChat } from "@tanstack/ai-gemini";
import { createOpenaiChat } from "@tanstack/ai-openai";
import { createOpenRouterText } from "@tanstack/ai-openrouter";
import type { AgentContext } from "../../agent/commands";
import { chatModels, maxPlanningCalls } from "../../agent/models";
import type { Doc } from "../_generated/dataModel";
import { geminiConfig, openaiConfig } from "./direct";
import { inlineImage, planTokenLimit, ProviderError, providerTimeout, type Reference } from "./generation";
import { openRouterError } from "./openrouter";
import { allowsImages, providerSchema } from "./planSchema";
import { imageInstructions, instructions, roleInstructions } from "./prompt";
import { trackPlanning, type Publish } from "./progress";
import { studioTools } from "./tools";

export async function planRequest(
  key: string, turn: Doc<"agentTurns">, text: string, context: AgentContext, references: Reference[], publish: Publish,
): Promise<unknown> {
  const model = chatModels[turn.settings.chatModel as keyof typeof chatModels];
  if (!model) throw new ProviderError("Modèle de conversation indisponible.");
  const parts: (TextPart | ImagePart)[] = [{ type: "text", content: text }];
  for (const reference of references) parts.push({ type: "text", content: reference.label }, inlineImage(reference));
  const messages: ModelMessage[] = [{ role: "user", content: parts }];
  const role = turn.settings.role ?? "general";
  const outputSchema = providerSchema(role);
  const abortController = new AbortController();
  let httpStatus: number | undefined;
  const options = {
    messages, threadId: turn._id, stream: true as const, debug: false, abortController,
    // The adapters can drop the HTTP status when parsing a provider error.
    wrapFetch: (next: typeof fetch) => async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await next(input, init);
      httpStatus = response.ok ? undefined : response.status;
      return response;
    },
    systemPrompts: [instructions, roleInstructions[role], ...(allowsImages(role) ? [imageInstructions] : [])],
    outputSchema,
    tools: studioTools(context, turn, references, outputSchema),
    agentLoopStrategy: maxIterations(maxPlanningCalls),
    middleware: [trackPlanning(turn, publish)],
  };
  const timeout = setTimeout(() => abortController.abort(), providerTimeout);
  try {
    const stream = model.provider === "openrouter"
      ? chat({
          ...options,
          adapter: createOpenRouterText(model.model, key, {
            appTitle: "Trame", timeoutMs: providerTimeout, retryConfig: { strategy: "none" },
          }),
          modelOptions: { maxCompletionTokens: planTokenLimit },
        })
      : model.provider === "gemini"
        ? chat({
            ...options,
            adapter: createGeminiChat(model.model, key, geminiConfig),
            modelOptions: { maxOutputTokens: planTokenLimit },
          })
        : chat({
            ...options,
            adapter: createOpenaiChat(model.model, key, openaiConfig),
            modelOptions: { store: false, max_output_tokens: planTokenLimit },
          });

    let plan: unknown;
    for await (const event of stream) {
      if (event.type === "CUSTOM" && event.name === "structured-output.complete") plan = event.value.object;
      if (event.type === "RUN_ERROR") {
        if (String(event.code).startsWith("structured-output")) throw new ProviderError("Réponse incomplète. Réduisez le nombre de cases.");
        const status = httpStatus ?? Number(event.code);
        if (model.provider === "openrouter" && status) throw openRouterError(status);
        throw Object.assign(new Error(event.message), { code: event.code, status });
      }
    }
    if (!plan || abortController.signal.aborted) throw new ProviderError("Demande interrompue. Vérifiez la facturation avant de reprendre.");
    return plan;
  } finally {
    clearTimeout(timeout);
  }
}
