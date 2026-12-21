import type { ReactNode } from "react";
import { exhaustedQuota, type Subscription } from "@/lib/comic/agent/limits";
import { percent } from "./usage";

export function UsageRing({ subscription, children }: { subscription: Subscription; children?: ReactNode }) {
  const { remaining } = subscription;
  const exhausted = exhaustedQuota(subscription);

  return (
    <span className="relative grid size-9 shrink-0 place-items-center">
      <svg aria-hidden="true" viewBox="0 0 36 36" fill="none" strokeWidth="2.25" className="absolute inset-0 size-full -rotate-90">
        <circle cx="18" cy="18" r="16" className="stroke-border" />
        <circle cx="18" cy="18" r="16" pathLength="100"
          strokeDasharray={`${remaining} 100`} strokeLinecap={remaining > 0 ? "round" : "butt"}
          className="stroke-brand motion-safe:transition-[stroke-dasharray] motion-safe:duration-300" />
      </svg>
      {children ?? (
        <span aria-hidden="true" className="relative size-4 bg-black mask-[url(/trame.svg)] mask-contain mask-center mask-no-repeat dark:bg-white" />
      )}
      <span className="sr-only">
        Quota Trame · {percent(remaining)} restants{exhausted && " · Quota insuffisant"}
      </span>
    </span>
  );
}
