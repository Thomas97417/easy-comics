"use node";
import { chat, maxIterations, type FinishInfo, type ImagePart, type ModelMessage, type TextPart } from "@tanstack/ai";
import { createGeminiChat } from "@tanstack/ai-gemini";
import { createOpenaiChat } from "@tanstack/ai-openai";
import { createOpenRouterText } from "@tanstack/ai-openrouter";
import type { AgentContext } from "../../agent/commands";
import { chatModels, maxPlanningCalls } from "../../agent/models";
import { narrativeTargets } from "../../agent/narrative";
import type { Doc } from "../_generated/dataModel";
import { geminiConfig, openaiConfig } from "./direct";
import { inlineImage, planTokenLimit, ProviderError, providerTimeout, type Reference } from "./generation";
import { readRouterPlan } from "./openrouter";
import { openRouterError } from "./routerErrors";
import { allowsImages, providerSchema } from "./planSchema";
import { imageInstructions, instructions, memoryInstructions, roleInstructions, toolInstructions } from "./prompt";
import { trackPlanning, type Publish } from "./progress";
import { studioTools } from "./tools";

export async function planRequest(
  key: string, turn: Doc<"agentTurns">, text: string, context: AgentContext, references: Reference[], publish: Publish,
  suggestTitle = false,
): Promise<unknown> {
  const model = chatModels[turn.settings.chatModel as keyof typeof chatModels];
  if (!model) throw new ProviderError("Modèle de conversation indisponible.");
  const parts: (TextPart | ImagePart)[] = [{ type: "text", content: text }];
  for (const reference of references) parts.push({ type: "text", content: reference.label }, inlineImage(reference));
  const messages: ModelMessage[] = [{ role: "user", content: parts }];
  const role = turn.settings.role ?? "general";
  const remember = narrativeTargets(turn.narrative).length > 0;
  const outputSchema = providerSchema(role, remember, suggestTitle);
  const router = model.provider === "openrouter" || model.provider === "trame";
  const toolSchema = router ? undefined : remember || suggestTitle ? providerSchema(role) : outputSchema;
  const middleware = [trackPlanning(turn, publish)];
  const systemPrompts = [
    instructions, roleInstructions[role], toolInstructions, ...(allowsImages(role) ? [imageInstructions] : []),
    ...(turn.narrative?.length ? [memoryInstructions] : []),
  ];
  if (suggestTitle) systemPrompts.push(
    "Dans conversationTitle, donne un titre français de 3 à 6 mots qui distingue le sujet de la demande " +
    "(ex. Répliques d’Iris, Découpage en 6 cases). Évite les formules de demande, le rôle et le numéro de page.",
  );
  if (turn.annotations?.length) {
    systemPrompts.push(
      "Pour chaque annotation, retrouve dans history la réponse portant son sourceTurnId. " +
      "pageId désigne la planche, sectionId une case ou un groupe, commandIndex la position dans commands à partir de zéro. " +
      "excluded liste les commandes non appliquées par index ou par identifiant de case préfixé par frame:. " +
      "Pour revisionTarget, renvoie le plan complet corrigé en préservant les retouches manuelles. " +
      "Sans sourceTurnId, vise ce plan à réviser. Les autres découpages sont des références historiques. " +
      "Ne les rejoue pas. Pour une planche déjà appliquée, les anciens alias peuvent avoir changé. Utilise uniquement " +
      "les identifiants actuels de readProject. Demande une précision uniquement si la cible reste ambiguë.",
    );
  }
  let completion: FinishInfo | undefined;
  if (router) {
    // Vertex rejects response_format + tools (400 INVALID_ARGUMENT), even though
    // AI Studio accepts them for the same OpenRouter model. Keep outputSchema off
    // this route, including the last turn: tool_choice "none" still sends tools.
    systemPrompts.push(
      "Pour la réponse finale, fournis uniquement un objet JSON conforme à ce schéma, sans Markdown. Commence par message.\n" +
        JSON.stringify(outputSchema),
    );
    middleware.push({ name: "openrouter-plan", onFinish(_, result) { completion = result; } });
  }
  const abortController = new AbortController();
  let httpStatus: number | undefined;
  let routerError: ProviderError | undefined;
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
    tools: studioTools(context, turn, references, toolSchema),
    agentLoopStrategy: maxIterations(maxPlanningCalls),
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
          modelOptions: { maxCompletionTokens: planTokenLimit },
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
        if (routerError) throw routerError;
        if (String(event.code).startsWith("structured-output")) throw new ProviderError("Réponse incomplète. Réduisez le nombre de cases.");
        const status = httpStatus ?? Number(event.code);
        if (router && status) {
          throw openRouterError(status, undefined, JSON.stringify(event.rawEvent ?? event.message));
        }
        throw Object.assign(new Error(event.message), { code: event.code, status });
      }
    }
    if (completion) plan = readRouterPlan(completion);
    if (!plan || abortController.signal.aborted) throw new ProviderError("Demande interrompue. Vérifiez la facturation avant de reprendre.");
    return plan;
  } finally {
    clearTimeout(timeout);
  }
}
