import { useMutation } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { modelProviders, optionsSchema, type AgentOptions } from "@my-better-t-app/backend/agent/models";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/errors";
import type { ConversationKey } from "./types";

export function useAgentSettings(
  draftKey: string, conversationKey: ConversationKey, settings: AgentOptions,
  onDraftSettings?: (settings: AgentOptions) => void,
) {
  const configure = useMutation(api.agent.studio.configure).withOptimisticUpdate((store, args) => {
    const list = { draftKey: args.draftKey };
    const conversations = store.getQuery(api.agent.studio.conversations, list);
    if (conversations) {
      const providers = modelProviders(args.settings);
      store.setQuery(api.agent.studio.conversations, list, conversations.map((item) =>
        item.conversationKey === args.conversationKey ? { ...item, providers } : item,
      ));
    }
    for (const { args: query, value } of store.getAllQueries(api.agent.studio.get)) {
      if (!value || query.draftKey !== args.draftKey || query.conversationKey !== args.conversationKey) continue;
      store.setQuery(api.agent.studio.get, query, { ...value, settings: optionsSchema.parse(args.settings) });
    }
  });

  function change(patch: Partial<AgentOptions>) {
    const next = { ...settings, ...patch };
    if (onDraftSettings) return onDraftSettings(next);
    void configure({ draftKey, conversationKey, settings: next }).catch((error) =>
      toast.error(comicActionMessage(error, "Réglages indisponibles.")),
    );
  }

  return change;
}
