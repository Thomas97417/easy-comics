import { useConvexAuth } from "convex/react";
import { useEffect, type ReactNode } from "react";
import { AgentImageProvider } from "@/components/studio/agent/image-session";
import { PublicationProvider } from "@/components/comics/publication/publication-session";
import { authClient } from "@/lib/auth-client";
import type { createPrivatePrefetch } from "@/lib/route-prefetch";

export function PrivatePrefetchSession({ prefetch, children }: {
  prefetch: ReturnType<typeof createPrivatePrefetch>;
  children: ReactNode;
}) {
  const { isAuthenticated } = useConvexAuth();
  const { data } = authClient.useSession();
  const owner = isAuthenticated ? data?.user.id : undefined;
  useEffect(() => {
    prefetch.setOwner(owner);
    return () => prefetch.setOwner(undefined);
  }, [owner, prefetch, data?.session.id]);
  return (
    <AgentImageProvider owner={owner} sessionId={data?.session.id}>
      <PublicationProvider owner={owner} sessionId={data?.session.id}>{children}</PublicationProvider>
    </AgentImageProvider>
  );
}
