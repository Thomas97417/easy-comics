import { useEffect, useState } from "react";
import {
  Check, CircleAlert, ClipboardCheck, FileText, Image, Layers3, Ruler, ScanSearch, ScanText, SquareDashedMousePointer, Wrench, X,
} from "lucide-react";
import type { Operation } from "@my-better-t-app/backend/agent/activity";
import { TraceDescription, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import { traceModel, type ActivityStep } from "@/lib/comic/agent/activity";
import { cn } from "@/lib/utils";
import { TraceCost, TraceDuration } from "./trace-cost";

const icons = {
  directComposition: ScanSearch,
  compareComposition: ClipboardCheck,
  planArtwork: Image,
  planLettering: ScanText,
  repairPlan: Wrench,
  inspectPage: FileText,
  inspectLayer: Layers3,
  getStudioPresets: Layers3,
  inspectSelection: SquareDashedMousePointer,
  getPagePreview: ScanSearch,
  measureText: ScanText,
  validateLayout: Ruler,
  proposeChanges: ClipboardCheck,
  illustration: Image,
} satisfies Record<Operation["tool"], typeof Image>;

export function Elapsed({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  const elapsed = Math.floor((now - startedAt) / 1000);
  return elapsed > 0 ? <TraceDescription aria-hidden="true">{elapsed} s</TraceDescription> : null;
}

export function OperationLine({ step }: { step: ActivityStep }) {
  const { tool, status, durationMs, startedAt, label } = step;
  const Icon = tool ? icons[tool] : ClipboardCheck;
  const running = status === "running";
  const problem = status === "review" || status === "interrupted";
  const Indicator = status === "review" ? CircleAlert : status === "interrupted" ? X : Check;
  return (
    <div className="w-full! min-w-0 flex-col">
      <TraceLine status={running ? "running" : problem ? "error" : undefined} className="w-full flex-wrap gap-x-1.5 gap-y-0.5">
        <TraceIcon className={cn(running && "text-primary")}><Icon /></TraceIcon>
        <TraceTitle className="flex-[1_1_7rem] overflow-visible text-clip whitespace-normal">
          {label}{running && "…"}
          {status === "corrected" && <span className="font-medium text-foreground"> · correction validée</span>}
          {status === "review" && " · à revoir"}
          {status === "interrupted" && " · étape interrompue"}
        </TraceTitle>
        {running && <span className="sr-only">En cours</span>}
        {status === "done" && <span className="sr-only">Étape terminée</span>}
        {running && startedAt !== undefined && <Elapsed startedAt={startedAt} />}
        {durationMs !== undefined && <TraceDuration ms={durationMs} />}
        {!running && <TraceIcon><Indicator className="size-3" /></TraceIcon>}
        {step.cost && <TraceCost cost={step.cost} />}
      </TraceLine>
      {(step.target || step.detail || step.model) && (
        <div className="mt-0.5 pl-5 text-[11px] leading-4 text-muted-foreground">
          {step.target && <span className="font-medium text-foreground">{step.target}</span>}
          {step.target && step.detail && " · "}{step.detail}
          {step.model && <div>{traceModel(step.model)}</div>}
        </div>
      )}
    </div>
  );
}
