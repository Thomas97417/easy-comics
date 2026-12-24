import type { ModelUsage } from "@my-better-t-app/backend/agent/models";
import { cn } from "@/lib/utils";

const levels = {
  Économique: { bars: 1, color: "bg-emerald-600 dark:bg-emerald-400" },
  Standard: { bars: 2, color: "bg-amber-600 dark:bg-amber-400" },
  Élevée: { bars: 3, color: "bg-primary" },
} satisfies Record<ModelUsage, { bars: number; color: string }>;

export function usageLevel(usage?: ModelUsage) {
  return usage ? levels[usage].bars : 0;
}

export function ModelUsageIndicator({ usage, compact = false }: { usage: ModelUsage; compact?: boolean }) {
  const { bars, color } = levels[usage];
  const description = "Consommation estimée · " + usage;
  return (
    <span role="img" aria-label={description} title={description}
      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
      <span className="mx-px flex h-2.5 -skew-x-12 gap-0.5">
        {[1, 2, 3].map((level) => (
          <span key={level} className={cn("w-1 rounded-[1px]", level <= bars ? color : "bg-foreground/15")} />
        ))}
      </span>
      {!compact && usage}
    </span>
  );
}
