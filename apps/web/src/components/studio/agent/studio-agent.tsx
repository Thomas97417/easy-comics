import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { providerForModel, type AgentOptions, type AgentProvider, type ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { BillingContext, useAgentAccess } from "@/components/subscription/access";

type TurnProvider = { chat: AgentProvider } | { images: AgentProvider };

// Only the selected conversation can override the account indicators for a single request.
export const TurnProviderContext = createContext<((value?: TurnProvider) => void) | undefined>(undefined);

export function useTurnProvider(usage: "chat" | "images", model?: string) {
  const setProvider = useContext(TurnProviderContext);
  const provider = model && providerForModel(model);
  useLayoutEffect(() => {
    if (!setProvider || !provider) return;
    setProvider(usage === "chat" ? { chat: provider } : { images: provider });
    return () => setProvider(undefined);
  }, [setProvider, usage, provider]);
}

function useAgentSession() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const user = useQuery(api.auth.getCurrentUser, isAuthenticated ? {} : "skip");
  const connection = useAgentAccess(user?._id);
  const connections: ProviderConnections = {
    trame: !!connection?.billing?.subscription,
    openrouter: !!connection?.connected,
    gemini: !!connection?.gemini,
    openai: !!connection?.openai,
  };
  // Keep draft settings until the first message creates a conversation.
  const [draft, setDraft] = useState<{ id: string; settings: AgentOptions }>();
  const [turnProvider, setTurnProvider] = useState<TurnProvider>();
  return { isLoading, isAuthenticated, user, connection, connections, draft, setDraft, turnProvider, setTurnProvider };
}

const StudioAgentContext = createContext<ReturnType<typeof useAgentSession> | null>(null);

export function StudioAgentProvider({ children }: { children: ReactNode }) {
  const session = useAgentSession();
  return (
    <StudioAgentContext value={session}>
      <BillingContext value={session.connection?.billing}>{children}</BillingContext>
    </StudioAgentContext>
  );
}

export function useStudioAgent() {
  const session = useContext(StudioAgentContext);
  if (!session) throw new Error("StudioAgentProvider manquant.");
  return session;
}

export function useAgentOwner() {
  return useContext(StudioAgentContext)?.user?._id;
}

export function useDraftSettings(id?: string) {
  const { draft, setDraft } = useStudioAgent();
  return {
    draftSettings: draft?.id === id ? draft?.settings : undefined,
    onDraftSettings: id ? (settings: AgentOptions) => setDraft({ id, settings }) : undefined,
  };
}
