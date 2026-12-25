import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { toast } from "@/components/ui/toast";
import type { Card, ConversationKey } from "./types";

export function useConversationCards(
  draftKey: string, conversationKey: ConversationKey, saved: Card[], composing: boolean, seriesId?: string,
) {
  // Each mounted chat keeps its own draft until the first successful send creates the thread.
  const [disabled, setDisabled] = useState<Card["_id"][]>([]);
  const cards = composing ? saved.map((card) => ({
    ...card,
    enabled: !disabled.includes(card._id) && !card.mergedCardIds?.some((id) => disabled.includes(id)),
  })) : saved;
  const update = useMutation(api.agent.studio.setCardEnabled).withOptimisticUpdate((store, args) => {
    for (const { args: query, value } of store.getAllQueries(api.agent.studio.get)) {
      if (!value || query.draftKey !== args.draftKey || query.conversationKey !== args.conversationKey) continue;
      store.setQuery(api.agent.studio.get, query, {
        ...value,
        cards: value.cards.map((card) => card._id === args.id ? { ...card, enabled: args.enabled } : card),
      });
    }
  });

  function setEnabled(card: Card, enabled: boolean) {
    if (composing) {
      const ids = new Set([card._id, ...(card.mergedCardIds ?? [])]);
      setDisabled((current) => enabled ? current.filter((id) => !ids.has(id)) : [...current, card._id]);
      return;
    }
    void update({ draftKey, seriesId, conversationKey, id: card._id, enabled }).catch(() =>
      toast.error(`Impossible de modifier l’activation de « ${card.name} ».`),
    );
  }

  // Le texte de la série est une référence à part entière, hors quota visuel.
  // Convex vérifie toujours la sélection complète lors de l’envoi.
  const activeCards = cards.filter((card) => card.enabled !== false);
  return {
    guide: cards.find(card => card.kind === "story"),
    cards: cards.filter(card => card.kind !== "story"),
    activeCards: activeCards.filter(card => card.kind !== "story"),
    setEnabled,
    expectedCardIds: activeCards.map(card => card._id),
    initialDisabledCardIds: composing && activeCards.length < cards.length
      ? cards.filter((card) => !card.enabled).map((card) => card._id) : undefined,
  };
}
