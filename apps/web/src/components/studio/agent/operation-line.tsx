import { useEffect, useState } from "react";
import {
  Check, CircleAlert, ClipboardCheck, FileText, Image, Layers3, Ruler, ScanSearch, ScanText, SquareDashedMousePointer, Wrench, X,
} from "lucide-react";
import type { Operation } from "@my-better-t-app/backend/agent/activity";
import { TraceDescription, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import type { ActivityStep } from "@/lib/comic/agent/activity";
import { cn } from "@/lib/utils";
import { TraceCost } from "./trace-cost";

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

const seconds = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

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
  const Icon = tool ? icons[tool] : Wrench;
  const running = status === "running";
  const problem = status === "review" || status === "interrupted";
  const Indicator = status === "review" ? CircleAlert : status === "interrupted" ? X : Check;
  return (
    <TraceLine status={running ? "running" : problem ? "error" : undefined} className="w-full gap-1.5">
      <TraceIcon className={cn(running && "text-primary")}><Icon /></TraceIcon>
      <TraceTitle className="flex-1 overflow-visible text-clip whitespace-normal">
        {label}{running && "…"}
        {status === "review" && " · à revoir"}
        {status === "interrupted" && " · étape interrompue"}
      </TraceTitle>
      {running && <span className="sr-only">En cours</span>}
      {status === "done" && <span className="sr-only">Étape terminée</span>}
      {running && startedAt !== undefined && <Elapsed startedAt={startedAt} />}
      {durationMs !== undefined && (
        <TraceDescription className="text-[11px]">
          {durationMs < 1000 ? `${durationMs || "< 1"} ms` : `${seconds.format(durationMs / 1000)} s`}
        </TraceDescription>
      )}
      {!running && <TraceIcon><Indicator className="size-3" /></TraceIcon>}
      {step.cost && <TraceCost cost={step.cost} />}
    </TraceLine>
  );
}
