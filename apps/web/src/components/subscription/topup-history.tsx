import { usePaginatedQuery } from "convex/react";
import { ChevronDown } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatPrice } from "@/lib/format-price";
import { percent } from "./usage";

const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

function Purchases({ names }: { names: Record<string, string> }) {
  const { results, status, loadMore } = usePaginatedQuery(api.billing.orders.history, {}, { initialNumItems: 5 });
  if (status === "LoadingFirstPage") return <p role="status">Chargement…</p>;
  if (!results.length) return <p>Aucune recharge achetée.</p>;
  return (
    <>
      <ul className="divide-y">
        {results.map(({ id, size, paidAt, expiresAt, remaining, currency, amount, refund }) => (
          <li key={id} className="flex flex-wrap justify-between gap-2 py-3">
            <div>
              <p className="font-semibold">{names[size]} · {formatPrice(amount, currency)}</p>
              <p className="text-xs text-muted-foreground">Achetée le {date.format(paidAt)}</p>
            </div>
            <div className="text-end">
              {refund === "full" ? "Remboursée" : (
                <>
                  {refund === "partial" && <p>Remboursement partiel</p>}
                  {!remaining ? "Épuisée" : expiresAt <= Date.now() ? "Expirée" : (
                    <>
                      <p className="font-semibold text-teal-700 dark:text-teal-400">{percent(remaining)} restants</p>
                      <p className="text-xs text-muted-foreground">Expire le {date.format(expiresAt)}</p>
                    </>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      {status !== "Exhausted" && (
        <Button size="sm" variant="outline" disabled={status === "LoadingMore"} onClick={() => loadMore(5)}>Voir plus</Button>
      )}
    </>
  );
}

export function TopupHistory({ names }: { names: Record<string, string> }) {
  return (
    <Collapsible>
      <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 border-t py-3 font-semibold hover:text-primary">
        Historique des recharges <ChevronDown aria-hidden="true" className="size-4" />
      </CollapsibleTrigger>
      <CollapsibleContent><Purchases names={names} /></CollapsibleContent>
    </Collapsible>
  );
}
