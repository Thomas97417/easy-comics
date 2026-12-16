import { ImageIcon, MessageCircle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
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

export function Usage({ subscription, compact = false }: { subscription: Subscription; compact?: boolean }) {
  return (
    <div className={compact ? "space-y-2 text-[11px]" : "space-y-4 text-sm"}>
      <div className={compact ? "grid grid-cols-2 gap-4" : "grid gap-5 sm:grid-cols-2 sm:gap-8"}>
        {(["chat", "images"] as const).map((bucket) => {
          const value = subscription[bucket];
          const Icon = bucket === "chat" ? MessageCircle : ImageIcon;
          const name = bucket === "chat" ? "Assistant" : "Images";
          return (
            <div key={bucket} className="min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {!compact && <Icon aria-hidden="true" className="size-4 text-primary" />}{name}
                </span>
                <span className={cn("font-semibold tabular-nums", value <= 10 && "text-primary")}>{percent(value)}</span>
              </div>
              <progress
                aria-label={name + " · capacité restante cette semaine"}
                value={value}
                max={100}
                className={cn(
                  "block w-full appearance-none overflow-hidden rounded-full bg-border accent-brand [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-brand",
                  compact ? "mt-1 h-1" : "mt-2 h-2",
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
