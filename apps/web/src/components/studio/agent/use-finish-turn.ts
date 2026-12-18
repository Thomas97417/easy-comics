import { useMutation } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";

export function useFinishTurn() {
  return useMutation(api.agent.turns.finish).withOptimisticUpdate((store, { id }) => {
    for (const { args, value } of store.getAllQueries(api.agent.studio.conversations)) {
      if (!value?.some(({ proposal }) => proposal?.id === id)) continue;
      store.setQuery(api.agent.studio.conversations, args, value.map((conversation) =>
        conversation.proposal?.id === id ? { ...conversation, proposal: undefined, pendingStatus: undefined } : conversation,
      ));
    }
  });
}
