import { Sparkle } from "lucide-react";
import { lowQuotaPercent } from "@/lib/comic/agent/limits";
import { cn } from "@/lib/utils";

export function UsageRing({ remaining }: { remaining: number }) {
  return (
    <span aria-hidden="true" className="relative grid size-9 shrink-0 place-items-center motion-safe:transition-transform motion-safe:group-hover/button:scale-105">
      <svg viewBox="0 0 40 40" fill="none" strokeWidth="3.5" className="absolute inset-0 size-full -rotate-90">
        <circle cx="20" cy="20" r="17" className="stroke-foreground/10" />
        <circle cx="20" cy="20" r="17" pathLength="100" stroke="currentColor"
          strokeDasharray={`${remaining} 100`} strokeLinecap={remaining > 0 ? "round" : "butt"}
          className={cn("motion-safe:transition-[stroke-dasharray,color] motion-safe:duration-300",
            remaining <= lowQuotaPercent ? "text-destructive" : "text-brand dark:text-primary")} />
      </svg>
      <Sparkle className="size-4" />
    </span>
  );
}
