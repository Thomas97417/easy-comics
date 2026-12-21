import type { ReactNode } from "react";
import { exhaustedQuota, type Subscription } from "@/lib/comic/agent/limits";
import { percent } from "./usage";

function Ring({ value, radius, color }: { value: number; radius: number; color: string }) {
  return (
    <>
      <circle cx="18" cy="18" r={radius} className="stroke-border" />
      <circle cx="18" cy="18" r={radius} pathLength="100"
        strokeDasharray={`${value} 100`} strokeLinecap={value > 0 ? "round" : "butt"}
        className={`${color} motion-safe:transition-[stroke-dasharray] motion-safe:duration-300`} />
    </>
  );
}

export function UsageRing({ subscription, children }: { subscription: Subscription; children?: ReactNode }) {
  const { remaining, topup } = subscription;
  const exhausted = exhaustedQuota(subscription);

  return (
    <span className="relative grid size-9 shrink-0 place-items-center">
      <svg aria-hidden="true" viewBox="0 0 36 36" fill="none" strokeWidth="2.25" className="absolute inset-0 size-full -rotate-90">
        <Ring value={remaining} radius={topup ? 12 : 16} color="stroke-brand" />
        {topup && <Ring value={topup.remaining} radius={16} color="stroke-teal-600 dark:stroke-teal-400" />}
      </svg>
      {children ?? (
        <span aria-hidden="true" className="relative size-4 bg-black mask-[url(/trame.svg)] mask-contain mask-center mask-no-repeat dark:bg-white" />
      )}
      <span className="sr-only">
        Quota Trame · {percent(remaining)} restants{exhausted && " · Quota insuffisant"}
        {topup && ` · Recharges · ${percent(topup.remaining)} restants`}
      </span>
    </span>
  );
}
