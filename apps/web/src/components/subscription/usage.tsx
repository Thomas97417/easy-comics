import { ImageIcon, MessageCircle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { buckets, quotaColors, quotaNames, UsageRing, type Bucket } from "./usage-ring";
import type { Subscription } from "./access";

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
        {ending ? "Fin de l’abonnement le " : "Limites réinitialisées le "}{date.format(at)}
      </time>
    </span>
  );
}

export function Usage({ subscription, compact = false, onHighlight }: {
  subscription: Subscription;
  compact?: boolean;
  onHighlight?: (bucket?: Bucket) => void;
}) {
  return (
    <div className={compact ? "space-y-3 text-xs" : "space-y-4 text-sm"}>
      <div className={compact ? "grid gap-3" : "grid gap-5 sm:grid-cols-2 sm:gap-8"}>
        {buckets.map((bucket) => {
          const value = subscription[bucket];
          const Icon = bucket === "chat" ? MessageCircle : ImageIcon;
          const name = quotaNames[bucket];
          return (
            <div key={bucket} className="min-w-0"
              onPointerEnter={() => onHighlight?.(bucket)} onPointerLeave={() => onHighlight?.()}>
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {compact ? <UsageRing subscription={subscription} single={bucket} /> :
                    <Icon aria-hidden="true" className="size-4 text-primary" />}
                  {name}
                </span>
                <span className={cn("font-semibold tabular-nums", value <= 10 && "text-primary")}>{percent(value)}
                  {compact && <span className="text-[11px] font-normal text-muted-foreground"> restants</span>}
                </span>
              </div>
              <progress
                aria-label={name + " · capacité restante cette semaine"}
                value={value}
                max={100}
                className={cn(
                  "block w-full appearance-none overflow-hidden rounded-full bg-border [&::-moz-progress-bar]:bg-current [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-current",
                  compact ? ["mt-1.5 h-1.5", quotaColors[bucket]] : "mt-2 h-2 text-brand",
                )}
              />
            </div>
          );
        })}
      </div>
      <ResetTime subscription={subscription} />
    </div>
  );
}
