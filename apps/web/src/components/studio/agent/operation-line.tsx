import { useContext, useEffect, useState } from "react";
import {
  BookOpen, Check, CircleAlert, ClipboardCheck, FileText, Image, Layers3, Route, Ruler, ScanSearch, ScanText,
  Library, SquareDashedMousePointer, Users, Waypoints, Wrench, X,
} from "lucide-react";
import type { Operation } from "@my-better-t-app/backend/agent/activity";
import {
  TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle,
} from "@/components/ui/trace";
import { traceModel, type ActivityStep } from "@/lib/comic/agent/activity";
import { cn } from "@/lib/utils";
import { TraceCost, TraceDuration } from "./trace-cost";
import { TraceAction, TraceActions } from "./trace-action";

const icons = {
  directComposition: ScanSearch,
  compareComposition: ClipboardCheck,
  planBatch: Layers3,
  planArtwork: Image,
  planLettering: ScanText,
  reviewGraphics: ScanSearch,
  repairPlan: Wrench,
  readChapter: BookOpen,
  readPage: FileText,
  readStoryPlan: Waypoints,
  readStoryGraph: Waypoints,
  readStoryNodes: FileText,
  readReferences: BookOpen,
  proposeStoryChanges: Waypoints,
  proposeSeries: Library,
  searchSeries: ScanSearch,
  proposeReferences: ClipboardCheck,
  planStory: Route,
  readCharacters: Users,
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

export function OperationLine({ step, live = false }: { step: ActivityStep; live?: boolean }) {
  const action = useContext(TraceActions)?.action(step);
  const { tool, status, durationMs, startedAt, label } = step;
  const Icon = tool ? icons[tool] : ClipboardCheck;
  const running = status === "running";
  const problem = status === "review" || status === "interrupted";
  const Indicator = status === "review" ? CircleAlert : status === "interrupted" ? X : Check;
  const line = (
    <TraceLine status={running ? "running" : problem ? "error" : undefined} className="w-full flex-wrap gap-x-1.5 gap-y-0.5">
      <TraceIcon className={cn(running && "text-primary")}><Icon /></TraceIcon>
      <TraceTitle className="flex-[1_1_5rem] overflow-visible text-clip whitespace-normal">
        {label}{running && "…"}
        {status === "corrected" && <span className="font-medium text-foreground"> · correction validée</span>}
        {status === "review" && " · à revoir"}
        {status === "interrupted" && " · étape interrompue"}
      </TraceTitle>
      {running && <span className="sr-only">En cours</span>}
      {status === "done" && <span className="sr-only">Étape terminée</span>}
      {running && startedAt !== undefined && <Elapsed startedAt={startedAt} />}
      {!running && (
        <span className="ml-auto flex items-center gap-1">
          {durationMs !== undefined && <TraceDuration ms={durationMs} />}
          <TraceIcon><Indicator className="size-3" /></TraceIcon>
        </span>
      )}
      {step.cost && !live && <TraceCost cost={step.cost} />}
    </TraceLine>
  );
  const caption = (step.target || step.detail || step.model || step.continueFrom) && (
    <span className="mt-0.5 block pl-5 text-[11px] leading-4 text-muted-foreground">
      {step.target && <span className="font-medium text-foreground">{step.target}</span>}
      {step.target && step.detail && " · "}{step.detail}
      {step.model && <span className="block">{traceModel(step.model)}</span>}
      {step.continueFrom && (
        <span className="mt-1 flex items-center gap-1.5 text-xs font-medium text-primary">
          <Route aria-hidden className="size-3.5 shrink-0" />
          Suite après la page {step.continueFrom}
        </span>
      )}
    </span>
  );
  if (step.toolCall) return (
    <TraceCollapsible>
      <TraceCollapsibleTrigger className="min-h-6 w-full">{line}</TraceCollapsibleTrigger>
      {caption && <TraceAction action={action} className="w-full! min-w-0 flex-col">{caption}</TraceAction>}
      <TraceCollapsibleContent className="mt-1 mb-0 flex items-center gap-2 pl-3 text-[11px]">
        Outil <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">{tool}</code>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
  return (
    <TraceAction action={action} className="w-full! min-w-0 flex-col">
      {line}
      {caption}
      {step.creativeNote && (
        <span className="mt-1 block pl-5 text-xs leading-5 text-foreground">{step.creativeNote}</span>
      )}
    </TraceAction>
  );
}
