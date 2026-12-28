"use node";
import type { ImagePart, TextPart } from "@tanstack/ai";
import type { AgentContext } from "../../agent/commands";
import { continuePlan, type StageRequest } from "./stages";
import { correctionPrompt, planStep, type RepairInput } from "./corrections";
import { chatModels } from "../../agent/models";
import { narrativeTargets } from "../../agent/narrative";
import type { Doc } from "../_generated/dataModel";
import { checkPlan, imagePart, ProviderError, type Reference } from "./generation";
import { requestModel } from "./modelRequest";
import { providerSchema } from "./planSchema";
import {
  decisionInstructions, imageInstructions, instructions, memoryInstructions, pageInstructions,
  storyInstructions, toolInstructions,
} from "./prompt";
import { startPlanning, type Publish, type ToolHistory } from "./progress";
import { studioTools, toolMessages } from "./tools";
import { authoringInstructions, type Boards } from "./storyTools";

export type PendingInput = { repair: RepairInput } | { history: ToolHistory };

export async function planRequest(
  key: string, turn: Doc<"agentTurns">, text: string, context: AgentContext, references: Reference[], publish: Publish,
  suggestTitle = false, pending?: PendingInput,
  writing?: { boards: Boards; drafts: NonNullable<Doc<"agentTurns">["storyProposals"]> },
) {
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
  const { webtoon } = context;
  const { checkpoint } = turn;
  const history = pending && "history" in pending ? pending.history : undefined;
  const repair = pending && "repair" in pending ? pending.repair : undefined;
  const pages = references.filter(r => r.page);
  const session = startPlanning(turn, publish, { context, history, pages, boards: writing?.boards });
  const { middleware, operations } = session;
  const stageRequest: StageRequest = (phase, instruction, data, correction) => {
    const decide = !correction && (phase === "continue" || phase === "lettering");
    const guidance = correction ? correctionPrompt : decide ? decisionInstructions : "Termine la proposition à cette étape.";
    return requestModel(key, turn, [...parts, { type: "text", content: JSON.stringify({ ...data, correction }) }],
      [...prompts, instruction, guidance], providerSchema({ phase, webtoon, decide }), middleware);
  };
  if (checkpoint) {
    const { plan } = checkPlan(JSON.parse(checkpoint.plan), context);
    const result = await continuePlan(plan, checkpoint.nextStep, context, session, stageRequest, repair);
    return { ...result, operations, notes: checkpoint.notes, title: checkpoint.title };
  }

  const planningPrompts = suggestTitle ? [...prompts, titlePrompt] : prompts;
  if (writing) planningPrompts.push(authoringInstructions);
  if (history?.retryAfter !== undefined && history.retryAfter === turn.planningUsage?.calls) {
    planningPrompts.push("Ta réponse finale était illisible. Reprends les résultats des outils disponibles dans l’historique. Corrige le lot refusé s’il y en a un. Prépare les propositions demandées encore manquantes avec les outils dédiés. Ne répète aucune lecture ni proposition acceptée. Réponds ensuite uniquement par un objet JSON conforme au schéma, avec message et commands.");
  }
  const router = model.provider === "openrouter" || model.provider === "trame";
  const messages = history && await toolMessages(history.messages, pages);
  const first = await planStep({
    session, context, repair, writing: !!turn.storyProposals?.length,
    otherChapter: turn.storyProposals?.some(p => p.scope === "chapter" && !!JSON.parse(p.data).destination),
    request: correction => correction
      ? requestModel(key, turn, [...parts, { type: "text", content: JSON.stringify({ correction }) }],
          [...planningPrompts, correctionPrompt], providerSchema({ remember, suggestTitle, webtoon }), middleware)
      : requestModel(key, turn, parts, [...planningPrompts, toolInstructions, decisionInstructions],
          providerSchema({ remember, suggestTitle, webtoon, decide: true }), middleware,
          studioTools(context, turn, references, router ? undefined : providerSchema({ webtoon }), writing), messages),
  });
  const meta = "meta" in first ? first.meta : undefined;
  return { ...first, operations, notes: meta?.memory, title: meta?.conversationTitle };
}
