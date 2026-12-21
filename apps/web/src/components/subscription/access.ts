import { createContext, useEffect, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { AgentConnection } from "@/lib/comic/agent/limits";

export type { Subscription } from "@/lib/comic/agent/limits";
export const BillingContext = createContext<AgentConnection["billing"]>(undefined);
export const planNames = { pro: "Trame Pro", studio: "Trame Studio" };

// Convex re-runs queries on writes. A clock boundary can also be crossed
// without a write. Keep the composer mounted during this one re-subscription.
export function useAgentAccess(ownerId?: string) {
  const [refresh, setRefresh] = useState<number>();
  const result = useQuery(api.agent.keys.connection, !ownerId ? "skip" : refresh ? { refresh } : {});
  const last = useRef<{ ownerId: string; value: AgentConnection } | undefined>(undefined);
  useEffect(() => {
    if (ownerId && result) last.current = { ownerId, value: result };
    if (!ownerId) last.current = undefined;
    const sub = result?.billing?.subscription;
    if (!sub) return;
    const delay = Math.min(sub.expiresAt, sub.resetsAt, sub.topup?.refreshAt ?? sub.topup?.expiresAt ?? Infinity) - Date.now();
    // A full billing month can exceed the browser's signed 32-bit timer limit.
    const timer = setTimeout(() => setRefresh(Date.now()), Math.min(2_147_483_647, Math.max(5000, delay + 250)));
    return () => clearTimeout(timer);
  }, [result, ownerId, refresh]);
  return result ?? (refresh && ownerId && last.current?.ownerId === ownerId ? last.current.value : undefined);
}
