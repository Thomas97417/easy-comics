import { Sparkle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Subscription } from "./access";

export const buckets = ["chat", "images"] as const;
export type Bucket = typeof buckets[number];
export const quotaNames = { chat: "Assistant", images: "Images" };
export const quotaColors = { chat: "text-brand dark:text-primary", images: "text-teal-600 dark:text-teal-400" };

function Arc({ bucket, value, radius, highlight }: { bucket: Bucket; value: number; radius: number; highlight?: Bucket }) {
  return (
    <g className={cn(quotaColors[bucket], "motion-safe:transition-opacity", highlight && highlight !== bucket && "opacity-30")}>
      <circle cx="22" cy="22" r={radius} className="stroke-foreground/10" />
      <circle cx="22" cy="22" r={radius} pathLength="100" stroke="currentColor"
        strokeDasharray={`${value} 100`} strokeLinecap={value > 0 ? "round" : "butt"}
        strokeWidth={highlight === bucket ? 4.7 : undefined}
        className="motion-safe:transition-[stroke-dasharray,stroke-width] motion-safe:duration-300" />
    </g>
  );
}

export function UsageRing({ subscription, single, highlight }: {
  subscription: Subscription;
  single?: Bucket;
  highlight?: Bucket;
}) {
  return (
    <span aria-hidden="true" className={cn("relative grid shrink-0 place-items-center", single
      ? "size-3.5" : "size-10 motion-safe:transition-transform motion-safe:group-hover/button:scale-105")}>
      <svg viewBox="0 0 44 44" fill="none" strokeWidth={single ? 6 : 3.6} className="absolute inset-0 size-full -rotate-90">
        {single ? <Arc bucket={single} value={subscription[single]} radius={19} /> : buckets.map((bucket) => (
          <Arc key={bucket} bucket={bucket} value={subscription[bucket]} radius={bucket === "chat" ? 19 : 12.8}
            highlight={highlight} />
        ))}
      </svg>
      {!single && <Sparkle className="size-3.5" />}
    </span>
  );
}
