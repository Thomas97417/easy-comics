import { createContext, useContext, useState, type ReactNode } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { AgentOptions, ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { BillingContext, useAgentAccess } from "@/components/subscription/access";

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
  return { isLoading, isAuthenticated, user, connection, connections, draft, setDraft };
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

export function useDraftSettings(id?: string) {
  const { draft, setDraft } = useStudioAgent();
  return {
    draftSettings: draft?.id === id ? draft?.settings : undefined,
    onDraftSettings: id ? (settings: AgentOptions) => setDraft({ id, settings }) : undefined,
  };
}
