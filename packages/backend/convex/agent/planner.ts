"use node";
import { chat, type AgentLoopStrategy, type FinishInfo, type ImagePart, type ModelMessage, type TextPart } from "@tanstack/ai";
import { createGeminiChat } from "@tanstack/ai-gemini";
import { createOpenaiChat } from "@tanstack/ai-openai";
import { createOpenRouterText } from "@tanstack/ai-openrouter";
import type { AgentContext } from "../../agent/commands";
import { continuePlan, type StageRequest } from "./stages";
import { correctionPrompt, planStep } from "./corrections";
import { chatModels } from "../../agent/models";
import { narrativeTargets } from "../../agent/narrative";
import type { Doc } from "../_generated/dataModel";
import { geminiConfig, openaiConfig } from "./direct";
import { imagePart, PlanFormatError, planTokenLimit, ProviderError, providerTimeout, type Reference } from "./generation";
import { readRouterPlan } from "./openrouter";
import { openRouterError } from "./routerErrors";
import { providerSchema } from "./planSchema";
import {
  decisionInstructions, imageInstructions, instructions, memoryInstructions, pageInstructions,
  storyInstructions, toolInstructions,
} from "./prompt";
import { startPlanning, type Publish } from "./progress";
import { studioTools } from "./tools";

export async function planRequest(
  key: string, turn: Doc<"agentTurns">, text: string, context: AgentContext, references: Reference[], publish: Publish,
  suggestTitle = false,
): Promise<unknown> {
  const model = chatModels[turn.settings.chatModel as keyof typeof chatModels];
  if (!model) throw new ProviderError("Modèle de conversation indisponible.");
  const parts: (TextPart | ImagePart)[] = [{ type: "text", content: text }];
  for (const reference of references) parts.push({ type: "text", content: reference.label }, imagePart(reference));
  const remember = narrativeTargets(turn.narrative).length > 0;
  const prompts = [
    instructions, pageInstructions(context.webtoon), imageInstructions,
    ...(turn.storyGuide ? [storyInstructions] : []),
    ...(turn.narrative?.length ? [memoryInstructions] : []),
  ];
  const titlePrompt = "Dans conversationTitle, donne un titre français de 3 à 6 mots qui distingue le sujet de la demande " +
    "(ex. Répliques d’Iris, Découpage en 6 cases). Évite les formules de demande et le numéro de page.";
  if (turn.annotations?.length) {
    prompts.push(
      "Lis la demande (request) et les textes des annotations (annotations[].text) ensemble. Traite chaque note selon sa propre cible et son intention. " +
      "Le libellé identifie la cible et ne donne pas de consigne. Les images « Calque » correspondent aux identifiants de readProject. " +
      "Les images « Référence pour annotations[i] » illustrent la note d’indice i et servent uniquement de référence. " +
      "Par exemple, raccourcis une réplique dans sa bulle, retouche uniquement le dessin demandé et ajoute les effets en calques séparés. " +
      "Préserve les autres éléments. Si deux consignes se contredisent, demande une précision avant de modifier la planche.",
    );
  }
  if (turn.annotations?.some((note) => note.studio)) {
    prompts.push(
      "Les annotations avec studio visent directement le projet readProject. pageId indique la planche, " +
      "studio.layerId le calque ou groupe et studio.point la position en pixels depuis le haut gauche de la planche. " +
      "Avec studio.ui, label indique la commande ou la zone de l’atelier visée. Explique son usage si nécessaire. " +
      "Seule la planche active est modifiable, les autres servent de référence.",
    );
  }
  if (turn.annotations?.some((note) => !note.studio)) {
    prompts.push(
      "Pour chaque annotation sans studio, retrouve dans history la réponse portant son sourceTurnId. " +
      "pageId désigne la planche, sectionId une case ou un groupe, commandIndex la position dans commands à partir de zéro. " +
      "excluded liste les commandes non appliquées par index ou par identifiant de case préfixé par frame:. " +
      "Pour revisionTarget, renvoie le plan complet corrigé en préservant les retouches manuelles. " +
      "Sans sourceTurnId, vise ce plan à réviser. Les autres découpages sont des références historiques. " +
      "Ne les rejoue pas. Pour une planche déjà appliquée, les anciens alias peuvent avoir changé. Utilise uniquement " +
      "les identifiants actuels de readProject. Demande une précision uniquement si la cible reste ambiguë.",
    );
  }
  const deadline = Date.now() + providerTimeout;
  const { webtoon } = context;
  const planningPrompts = suggestTitle ? [...prompts, titlePrompt] : prompts;
  const router = model.provider === "openrouter" || model.provider === "trame";
  const toolSchema = router ? undefined : providerSchema({ webtoon });
  const session = startPlanning(turn, publish, { context, deadline, pages: references.filter(r => r.page) });
  const first = await planStep({
    session, context, deadline,
    request: correction => correction
      ? requestModel(key, turn, [...parts, { type: "text", content: JSON.stringify({ correction }) }],
          [...planningPrompts, correctionPrompt], providerSchema({ remember, suggestTitle, webtoon }), session.middleware, deadline)
      : requestModel(key, turn, parts, [...planningPrompts, toolInstructions, decisionInstructions],
          providerSchema({ remember, suggestTitle, webtoon, decide: true }), session.middleware, deadline,
          studioTools(context, turn, references, toolSchema)),
  });
  if (first.nextStep === "finish") return { ...first.meta, ...first.plan };

  const stageRequest: StageRequest = (phase, instruction, data, correction) => {
    const decide = !correction && (phase === "continue" || phase === "lettering");
    const guidance = correction ? correctionPrompt : decide ? decisionInstructions : "Termine la proposition à cette étape.";
    return requestModel(key, turn, [...parts, { type: "text", content: JSON.stringify({ ...data, correction }) }],
      [...prompts, instruction, guidance], providerSchema({ phase, webtoon, decide }), session.middleware, deadline);
  };
  const plan = await continuePlan(first.plan, first.nextStep, context, session, deadline, stageRequest);
  return { ...first.meta, ...plan };
}

export async function requestModel(
  key: string, turn: Doc<"agentTurns">, parts: (TextPart | ImagePart)[], systemPrompts: string[],
  outputSchema: Record<string, unknown>, tracker: ReturnType<typeof startPlanning>["middleware"], deadline: number,
  tools?: ReturnType<typeof studioTools>,
) {
  const model = chatModels[turn.settings.chatModel as keyof typeof chatModels];
  const router = model.provider === "openrouter" || model.provider === "trame";
  const messages: ModelMessage[] = [{ role: "user", content: parts }];
  const middleware = [tracker];
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new ProviderError("Délai de préparation dépassé.");
  let completion: FinishInfo | undefined;
  if (router) {
    // Vertex rejects response_format + tools (400 INVALID_ARGUMENT), even though
    // AI Studio accepts them for the same OpenRouter model. Keep outputSchema off
    // tool-enabled requests. Independent composition passes can use JSON mode.
    systemPrompts.push(
      "Pour la réponse finale, fournis uniquement un objet JSON conforme à ce schéma, sans Markdown. Commence par message.\n" +
        JSON.stringify(outputSchema),
    );
    middleware.push({ name: "openrouter-plan", onFinish(_, result) { completion = result; } });
  }
  const abortController = new AbortController();
  let httpStatus: number | undefined;
  let routerError: ProviderError | undefined;
  // The SDK defaults to five turns. Only tool results need another model turn
  // here. Further composition steps go through validation in continuePlan.
  const agentLoopStrategy: AgentLoopStrategy = ({ lastTurnToolCallCount, finishReason }) =>
    !!tools && lastTurnToolCallCount > 0 && finishReason !== "length" && finishReason !== "content_filter";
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
  const timeout = setTimeout(() => abortController.abort(), remaining);
  try {
    const stream = router
      ? chat({
          ...options,
          // Hydrogen is available on OpenRouter but missing from the adapter's generated model list.
          adapter: createOpenRouterText(model.model as Parameters<typeof createOpenRouterText>[0], key, {
            appTitle: "Trame", timeoutMs: remaining, retryConfig: { strategy: "none" },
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
        if (routerError) throw routerError;
        if (String(event.code).startsWith("structured-output")) throw new PlanFormatError("Réponse incomplète. Le modèle n’a pas fourni une proposition valide.");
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
