import { useState } from "react";
import { CircleAlert, ListChecks, LoaderCircle } from "lucide-react";
import {
  Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceIcon, TraceLine, TraceTitle,
} from "@/components/ui/trace";
import { activitySteps } from "@/lib/comic/agent/activity";
import { OperationLine } from "./operation-line";
import { ChatUsage } from "./trace-cost";
import type { Turn } from "./types";

export function PlanningActivity({ turn }: { turn: Turn }) {
  const [open, setOpen] = useState<boolean>();
  const { calls, tokens } = turn;
  const planning = turn.status === "planning";
  const steps = activitySteps(turn.operations, turn.activity, turn.costs?.images);
  const count = steps.length;
  const legacyCosts = !turn.costs && turn.spent > 0 && turn.outputs.length > 0;
  const details = !!(count || calls || tokens || turn.costs || legacyCosts);
  if (!planning && !details) return null;

  const review = steps.filter((step) => step.status === "review").length;
  const interrupted = steps.some((step) => step.status === "interrupted");
  const live = turn.partial ? "Rédaction de la réponse…" : "Préparation de la proposition…";
  const summary = !count ? "Détails de l’activité" : interrupted ? "Activité interrompue"
    : count === 1 ? "1 étape effectuée" : `${count} étapes effectuées`;
  const header = (
    <TraceLine status={planning ? "running" : interrupted ? "error" : undefined} className="font-medium">
      <TraceIcon>
        {planning ? <LoaderCircle className="text-primary motion-safe:animate-spin" />
          : interrupted || review ? <CircleAlert className="text-destructive" /> : <ListChecks />}
      </TraceIcon>
      <TraceTitle role={planning ? "status" : undefined}>
        {planning ? live : summary}
        {!planning && review > 0 && <span className="text-destructive"> · {review} à revoir</span>}
      </TraceTitle>
    </TraceLine>
  );

  return (
    <Trace>
      {details ? (
        <TraceCollapsible open={open ?? planning} onOpenChange={setOpen}>
          <TraceCollapsibleTrigger className="min-h-6 rounded-sm focus-visible:outline-offset-1">{header}</TraceCollapsibleTrigger>
          <TraceCollapsibleContent className="mt-1 pl-3">
            <Trace className="gap-1.5" aria-live={planning ? "polite" : undefined}>
              {steps.filter((step) => step.tool !== "illustration").map((step, index) => (
                <OperationLine key={index} step={step} />
              ))}
              <ChatUsage turn={turn} />
              {steps.filter((step) => step.tool === "illustration").map((step) => (
                <OperationLine key={step.label} step={step} />
              ))}
              {legacyCosts && <p className="text-[11px]">Seul le total a été enregistré pour cette demande.</p>}
            </Trace>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      ) : header}
    </Trace>
  );
}
