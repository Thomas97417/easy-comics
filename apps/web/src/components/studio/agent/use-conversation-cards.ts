import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { toast } from "@/components/ui/toast";
import type { Card, ConversationKey } from "./types";

export function useConversationCards(
  draftKey: string, conversationKey: ConversationKey, saved: Card[], composing: boolean,
) {
  // Each mounted chat keeps its own draft until the first successful send creates the thread.
  const [disabled, setDisabled] = useState<Card["_id"][]>([]);
  const cards = composing ? saved.map((card) => ({ ...card, enabled: !disabled.includes(card._id) })) : saved;
  const update = useMutation(api.agent.studio.setCardEnabled).withOptimisticUpdate((store, args) => {
    const query = { draftKey: args.draftKey, conversationKey: args.conversationKey };
    const thread = store.getQuery(api.agent.studio.get, query);
    if (!thread) return;
    store.setQuery(api.agent.studio.get, query, {
      ...thread,
      cards: thread.cards.map((card) => card._id === args.id ? { ...card, enabled: args.enabled } : card),
    });
  });

  function setEnabled(card: Card, enabled: boolean) {
    if (composing) {
      setDisabled((current) => enabled ? current.filter((id) => id !== card._id) : [...current, card._id]);
      return;
    }
    void update({ draftKey, conversationKey, id: card._id, enabled }).catch(() =>
      toast.error(`Impossible de modifier l’activation de « ${card.name} ».`),
    );
  }

  const activeIds = cards.filter((card) => card.enabled !== false).map((card) => card._id);
  return {
    cards,
    setEnabled,
    activeCount: cards.length ? activeIds.length : undefined,
    expectedCardIds: activeIds,
    initialDisabledCardIds: composing && activeIds.length < cards.length
      ? cards.filter((card) => !card.enabled).map((card) => card._id) : undefined,
  };
}
