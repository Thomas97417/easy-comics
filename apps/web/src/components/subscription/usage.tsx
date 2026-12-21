import { ChevronDown, ImageIcon, MessageCircle, RefreshCw } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { availableQuota, exhaustedQuota, lowQuotaPercent } from "@/lib/comic/agent/limits";
import { cn } from "@/lib/utils";
import type { Subscription } from "./access";

const buckets = ["chat", "images"] as const;
const quotaNames = { chat: "Assistant", images: "Images" };

const date = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const percentage = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export function percent(value: number) {
  if (value > 0 && value < 0.1) return "< 0,1 %";
  return percentage.format(value) + " %";
}

export function ResetTime({ subscription }: { subscription: Subscription }) {
  const { canceling, resetsAt, expiresAt } = subscription;
  const ending = canceling && expiresAt <= resetsAt;
  const at = ending ? expiresAt : resetsAt;
  return (
    <span className="inline-flex items-center gap-1.5 leading-4 text-muted-foreground">
      <RefreshCw aria-hidden="true" className="size-3 shrink-0" />
      <time dateTime={new Date(at).toISOString()}>
        {ending ? "Fin de l’abonnement le " : "Réinitialisation le "}
        <span className="inline-block">{date.format(at)}</span>
      </time>
    </span>
  );
}

function Consumption({ usage }: { usage: Subscription["usage"] }) {
  const used = usage.chat + usage.images;
  return (
    <Collapsible>
      <CollapsibleTrigger className="group flex min-h-8 w-full cursor-pointer items-center gap-1 rounded-sm text-left font-medium hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
        Détail de la consommation
        <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">{percent(used)}</span>
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 group-aria-expanded:rotate-180 motion-safe:transition-transform" />
      </CollapsibleTrigger>
      <CollapsibleContent className="h-(--collapsible-panel-height) overflow-hidden motion-safe:transition-[height] motion-safe:duration-200 data-ending-style:h-0 data-starting-style:h-0">
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 py-2">
          {buckets.map((bucket) => {
            const Icon = bucket === "chat" ? MessageCircle : ImageIcon;
            return (
              <div key={bucket} className="col-span-full grid grid-cols-subgrid items-center">
                <span className="inline-flex items-center gap-1.5">
                  <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" />
                  {quotaNames[bucket]}
                </span>
                <span aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-border">
                  <span className={cn("block h-full rounded-full motion-safe:transition-[width]",
                    bucket === "chat" ? "bg-brand dark:bg-primary" : "bg-teal-600 dark:bg-teal-400")}
                    style={{ width: Math.min(usage[bucket], 100) + "%" }} />
                </span>
                <span className="text-right font-medium tabular-nums">{percent(usage[bucket])}</span>
              </div>
            );
          })}
          {used > 100 + 1e-8 && (
            <p className="col-span-full text-pretty text-muted-foreground">
              La consommation dépasse le quota de votre offre actuelle. Aucun supplément ne sera facturé.
            </p>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function Usage({ subscription, compact = false }: { subscription: Subscription; compact?: boolean }) {
  const { remaining, usage, topup } = subscription;
  if (!usage) return <p role="status" className="text-muted-foreground">Quota temporairement indisponible.</p>;
  const available = availableQuota(subscription);
  const low = available <= lowQuotaPercent;
  const warning = available <= 5 ? "Quota presque épuisé" : low ? "Quota faible" :
    available <= 25 ? "Dernier quart du quota" : null;
  return (
    <div className={compact ? "space-y-1.5 text-xs" : "space-y-3 text-sm"}>
      <div className="flex items-baseline gap-1.5">
        <strong className={cn("font-semibold tracking-tight tabular-nums", compact ? "text-xl" : "text-2xl",
          low && "text-destructive")}>{percent(remaining)}</strong>
        <span className="text-muted-foreground">restants</span>
      </div>
      <progress
        aria-label="Quota Trame mensuel restant"
        value={remaining}
        max={100}
        className={cn(
          "block w-full appearance-none overflow-hidden rounded-full bg-border [&::-moz-progress-bar]:bg-current [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-current",
          compact ? "h-1.5" : "h-2", low ? "text-destructive" : "text-brand dark:text-primary",
        )}
      />
      <ResetTime subscription={subscription} />
      <Consumption usage={usage} />
      {topup && (
        <section aria-label="Solde des recharges" className="space-y-2 border-t pt-3">
          <div className="flex items-center justify-between gap-2 font-semibold text-teal-700 dark:text-teal-400">
            <span>Recharges</span>
            <span className="tabular-nums">{percent(topup.remaining)} restants</span>
          </div>
          <progress aria-label="Solde des recharges" value={topup.remaining} max={100}
            className="block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-border text-teal-600 dark:text-teal-400 [&::-moz-progress-bar]:bg-current [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-current" />
          <p>Équivalent à {percent(topup.equivalent)} de votre quota mensuel.</p>
          <p className="text-muted-foreground">
            {topup.count > 1 ? "Première expiration le " : "Expiration le "}
            <time dateTime={new Date(topup.expiresAt).toISOString()}>{date.format(topup.expiresAt)}</time>
          </p>
          {topup.first && <p>La recharge qui expire avant le renouvellement est utilisée en priorité.</p>}
        </section>
      )}
      {exhaustedQuota(subscription) ? (
        <p role="status" className="text-pretty text-destructive">
          {available === 0 ? "Quota Trame épuisé." : "Solde insuffisant pour un nouvel appel Trame."} Aucun changement automatique de fournisseur.
        </p>
      ) : warning && <p role="status" className={low ? "text-destructive" : "text-primary"}>{warning}</p>}
    </div>
  );
}
