import { useQuery } from "@tanstack/react-query";
import { useAction } from "convex/react";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { money } from "@/lib/comic/agent/costs";
import { cn } from "@/lib/utils";
import { useStudioAgent } from "../agent/studio-agent";
import { IconButton } from "../studio-controls";

export function useOpenRouterBalance() {
  const { user, connection } = useStudioAgent();
  const readBalance = useAction(api.agent.openrouter.balance);
  const ownerId = connection?.connected ? user?._id : undefined;
  const keyHash = connection?.keyHash;
  const query = useQuery({
    queryKey: ["openrouter-balance", ownerId, keyHash, connection?.balanceRevision],
    queryFn: () => readBalance({}),
    enabled: !!ownerId,
    // Keep the last reading during a refresh, never across accounts or key changes.
    placeholderData: (last, previous) => ownerId && previous?.queryKey[1] === ownerId && previous.queryKey[2] === keyHash
      ? last : undefined,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  return {
    data: ownerId && query.isSuccess ? query.data : null,
    loading: query.isFetching,
    refresh: () => { if (ownerId && !query.isFetching) void query.refetch(); },
  };
}

export type OpenRouterBalance = ReturnType<typeof useOpenRouterBalance>;

export function BalanceLabel({ remaining }: { remaining: number }) {
  return (
    <span className="grid max-w-22 shrink-0 gap-0.5 text-right">
      <span className="sr-only">Solde OpenRouter · {money(remaining)}</span>
      <span aria-hidden="true" className={cn("truncate text-[13px] font-semibold tabular-nums", remaining <= 0 && "text-destructive")}>
        {money(remaining, "compact")}
      </span>
      <span aria-hidden="true" className="text-[11.5px] font-normal text-muted-foreground">OpenRouter</span>
    </span>
  );
}

export function BalanceDetails({ data, loading, refresh }: OpenRouterBalance) {
  return (
    <div className="px-3.5 pb-3">
      <div className="flex items-center justify-between gap-1">
        <div className="min-w-0">
          <a href="https://openrouter.ai/settings/credits" target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground hover:underline">
            Crédits OpenRouter <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </a>
          <p aria-live="polite" className="mt-0.5">
            {data ? (
              <strong className={cn("text-xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere]", data.remaining <= 0 && "text-destructive")}>
                {money(data.remaining)}
              </strong>
            ) : loading ? "Chargement du solde…" : "Solde indisponible"}
          </p>
        </div>
        <IconButton label="Actualiser le solde OpenRouter" disabled={loading} onClick={refresh}>
          <RefreshCw className={cn("size-3.5", loading && "motion-safe:animate-spin")} />
        </IconButton>
      </div>
      {data?.grants !== undefined && data.grants > 0 && (
        <p className="mt-1 text-muted-foreground">Crédits offerts sous conditions · {money(data.grants)}</p>
      )}
    </div>
  );
}
