import { useMutation } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { optionsSchema, type AgentOptions } from "@my-better-t-app/backend/agent/models";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/errors";
import type { ConversationKey } from "./types";

export function useAgentSettings(
  draftKey: string, conversationKey: ConversationKey, settings: AgentOptions,
  onDraftSettings?: (settings: AgentOptions) => void,
) {
  const configure = useMutation(api.agent.studio.configure).withOptimisticUpdate((store, args) => {
    const query = { draftKey: args.draftKey, conversationKey: args.conversationKey };
    const studio = store.getQuery(api.agent.studio.get, query);
    if (studio) store.setQuery(api.agent.studio.get, query, { ...studio, settings: optionsSchema.parse(args.settings) });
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
