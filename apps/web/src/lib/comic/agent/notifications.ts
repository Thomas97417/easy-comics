import { linkOptions } from "@tanstack/react-router";

export const mainConversation = "principale";

export const agentCompletionMessages = {
  approval: "Découpage à valider",
  ready: "Proposition à appliquer",
  answered: "L’agent a répondu",
  failed: "La demande de l’agent a échoué",
};

export function agentConversationLink({ draftKey, conversationKey }: { draftKey: string; conversationKey?: string }) {
  return linkOptions({
    to: "/atelier",
    search: { brouillon: draftKey, conversation: conversationKey ?? mainConversation },
  });
}
