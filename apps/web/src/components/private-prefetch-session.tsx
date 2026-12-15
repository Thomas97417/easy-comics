import { useConvexAuth } from "convex/react";
import { useEffect } from "react";
import { authClient } from "@/lib/auth-client";
import type { createPrivatePrefetch } from "@/lib/route-prefetch";

export function PrivatePrefetchSession({ prefetch }: { prefetch: ReturnType<typeof createPrivatePrefetch> }) {
  const { isAuthenticated } = useConvexAuth();
  const { data } = authClient.useSession();
  const owner = isAuthenticated ? data?.user.id : undefined;
  useEffect(() => {
    prefetch.setOwner(owner);
    return () => prefetch.setOwner(undefined);
  }, [owner, prefetch, data?.session.id]);
  return null;
}
