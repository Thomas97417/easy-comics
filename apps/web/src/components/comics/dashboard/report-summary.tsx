import { BookOpenCheck, Eye, MoveRight, UserRoundPlus } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import { Skeleton } from "@/components/ui/skeleton";
import { rate, type CreatorReport } from "@/lib/comic/creator-dashboard";
import { fullNumber } from "@/lib/format-count";

const metrics = [
  { id: "views", icon: Eye, name: "Vues" },
  { id: "followers", icon: UserRoundPlus, name: "Nouveaux abonnés" },
  { id: "finished", icon: BookOpenCheck, name: "Lectures complètes" },
  { id: "continued", icon: MoveRight, name: "Passage à la suite" },
] as const;

function summaryValues({ totals, since, allTime, newFollowers }: CreatorReport) {
  const { views, started, finished, continued, eligible } = totals;
  return {
    views: {
      value: since === undefined && allTime > 0 ? "—" : <CompactCount count={views} />,
      detail: `${fullNumber.format(allTime)} depuis la publication`,
    },
    followers: { value: <CompactCount count={newFollowers} />, detail: "Toujours abonnés au profil" },
    finished: {
      value: rate(finished, started),
      detail: started ? `${fullNumber.format(finished)} sur ${fullNumber.format(started)} lectures` : "Aucune lecture mesurée",
    },
    continued: {
      value: rate(continued, eligible),
      detail: eligible ? `${fullNumber.format(continued)} sur ${fullNumber.format(eligible)} fins avec suite` : "Aucune suite à mesurer",
    },
  };
}

export function ReportSummary({ report }: { report?: CreatorReport }) {
  const values = report && summaryValues(report);
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-xl border bg-card lg:grid-cols-4">
      {metrics.map(({ id, name, icon: Icon }) => (
        <div key={id} className="space-y-1.5 p-3 even:border-l nth-[n+3]:border-t sm:p-5 lg:border-l lg:first:border-l-0 lg:nth-[n+3]:border-t-0">
          <dt className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
            <Icon className="size-4 shrink-0 text-primary max-[420px]:hidden" aria-hidden="true" />{name}
          </dt>
          <dd className="flex min-h-[1lh] items-center text-[clamp(1.55rem,4vw,2.35rem)] leading-tight font-bold tracking-tight tabular-nums">
            {values ? values[id].value : <Skeleton className="h-[0.85em] w-[2.25em] rounded-md" />}
          </dd>
          <dd className="flex min-h-5 items-center text-xs leading-5 text-muted-foreground">
            {values ? values[id].detail : <Skeleton className="h-3 w-4/5 max-w-36 rounded-sm" />}
          </dd>
        </div>
      ))}
    </dl>
  );
}
