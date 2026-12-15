import { ChevronRight, Wrench } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import type { Turn } from "./types";

export function PlanningActivity({ turn }: { turn: Turn }) {
  const { activity = [], calls, tokens } = turn;
  const planning = turn.status === "planning";
  if (!calls && !activity.length) return null;
  const usage = (
    <span className="flex flex-wrap items-center gap-x-1.5 tabular-nums">
      {calls && <span><CompactCount count={calls} /> appel{calls > 1 ? "s" : ""} de chat</span>}
      {!!tokens && <span>· <CompactCount count={tokens} /> tokens</span>}
    </span>
  );
  return (
    <div className="text-[11px] leading-4 text-muted-foreground">
      {activity.length ? (
        <details key={planning ? "live" : "history"} open={planning} className="group">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-sm hover:text-foreground">
            <ChevronRight className="size-3.5 group-open:rotate-90" aria-hidden="true" />
            <span className="font-medium">Activité</span>
            <span aria-hidden="true">·</span>
            {usage}
          </summary>
          <ol className="mt-1.5 space-y-1 border-l pl-2.5">
            {activity.map((label, index) => (
              <li key={index} className="flex items-center gap-1.5">
                <Wrench className="size-3" aria-hidden="true" /> {label}
              </li>
            ))}
          </ol>
        </details>
      ) : usage}
    </div>
  );
}
