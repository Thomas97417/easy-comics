import { useQueryClient } from "@tanstack/react-query";
import { createContext, useEffect, useMemo, type ReactNode } from "react";
import { watchAgentImages, type ImageSession } from "@/lib/comic/agent/image-cache";

export const AgentImageSession = createContext<ImageSession | null>(null);

export function AgentImageProvider({ owner, sessionId, children }: {
  owner?: string;
  sessionId?: string;
  children: ReactNode;
}) {
  const client = useQueryClient();
  const session = useMemo(() => owner && sessionId ? { client, owner, sessionId } : null, [client, owner, sessionId]);
  useEffect(() => session ? watchAgentImages(session) : undefined, [session]);
  return <AgentImageSession.Provider value={session}>{children}</AgentImageSession.Provider>;
}
