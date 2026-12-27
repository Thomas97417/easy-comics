import { Fragment, useContext, useState } from "react";
import { CircleAlert, ListChecks, LoaderCircle, LocateFixed } from "lucide-react";
import {
  Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceIcon, TraceLine, TraceTitle,
} from "@/components/ui/trace";
import { activitySteps, renderSteps } from "@/lib/comic/agent/activity";
import { OperationLine } from "./operation-line";
import { ChatUsage, TraceCost } from "./trace-cost";
import { TraceAttempts } from "./trace-attempts";
import { TraceActions } from "./trace-action";
import { TraceCanvas } from "./trace-canvas";
import { TraceLinks } from "./trace-links";
import type { Turn } from "./types";

type Props = {
  turn: Turn;
  targets?: Map<number, string>;
  preview?: Parameters<typeof renderSteps>[0];
};

export function PlanningActivity({ turn, targets, preview }: Props) {
  const [open, setOpen] = useState<boolean>();
  const { calls, tokens } = turn;
  const planning = turn.status === "planning";
  const steps = [
    ...activitySteps(turn.operations, turn.activity, turn.costs?.images, turn.trace?.locations),
    ...renderSteps(preview),
  ];
  const count = steps.filter(step => step.status !== "running" && step.status !== "interrupted").length;
  const running = steps.find(step => step.status === "running");
  const busy = planning || !!running;
  const retries = turn.retries?.reduce((sum, n) => sum + n, 0) ?? 0;
  const legacyCosts = !turn.costs && turn.spent > 0 && turn.outputs.length > 0;
  const actions = useContext(TraceActions);
  const canvas = useContext(TraceCanvas);
  const canLocate = canvas && actions && (actions.changes.length > 0 || steps.some(step => actions.action(step)?.target));
  const links = canLocate || (actions && turn.trace?.cards.length);
  const details = !!(steps.length || calls || tokens || turn.costs || legacyCosts || retries || links);
  if (!planning && !details) return null;

  const review = steps.filter(step => step.status === "review" && !step.repair).length;
  const paused = turn.direction?.stage === "paused";
  const interrupted = !turn.pauseRequested && !paused && (turn.status === "failed" ||
    turn.direction?.stage === "failed" || (!turn.direction && steps.some((step) => step.status === "interrupted")));
  const corrections = steps.filter(step => step.repair && step.status === "done").length;
  const failedRepair = steps.find(step => step.repair && (step.status === "review" || step.status === "interrupted"));
  const live = turn.pauseRequested ? "Arrêt après l’appel en cours…" : running?.repair ? "Correction automatique en cours…"
    : !planning && running ? running.label + "…" : turn.partial ? "Rédaction de la réponse…" : "Préparation de la proposition…";
  const summary = paused ? "Analyse en pause" : turn.pauseRequested ? "Préparation en pause"
    : failedRepair ? (failedRepair.status === "review" ? "Échec de la correction automatique" : "Correction automatique interrompue")
    : interrupted ? "Activité interrompue" : !count ? turn.planningUsage?.detail ?? "Détails de l’activité"
    : count === 1 ? "1 étape effectuée" : `${count} étapes effectuées`;
  const usage = turn.planningUsage;
  const firstOutput = !usage && turn.direction ? -1 : steps.findIndex(step =>
    step.tool === "illustration" || step.tool === "directComposition" || step.tool === "compareComposition" || !step.tool);
  const chat = <ChatUsage turn={turn} usage={usage} model={usage && turn.settings.chatModel} />;
  const pending = (turn.outputs?.length ?? 0) + 1;
  const header = (
    <TraceLine status={busy ? "running" : interrupted ? "error" : undefined} className="font-medium">
      <TraceIcon>
        {busy ? <LoaderCircle className="text-primary motion-safe:animate-spin" />
          : interrupted || review ? <CircleAlert className="text-destructive" /> : <ListChecks />}
      </TraceIcon>
      <TraceTitle role={busy ? "status" : undefined} className="whitespace-normal">
        {busy ? live : summary}
        {!busy && corrections > 0 && ` · ${corrections} correction${corrections > 1 ? "s" : ""} automatique${corrections > 1 ? "s" : ""}`}
        {!busy && !failedRepair && review > 0 && <span className="text-destructive"> · {review} à revoir</span>}
        {retries > 0 && ` · ${retries} reprise${retries > 1 ? "s" : ""}`}
      </TraceTitle>
      {canLocate && (
        <TraceIcon className="text-primary" title="Localiser les éléments sur le canevas"><LocateFixed /></TraceIcon>
      )}
    </TraceLine>
  );

  return (
    <Trace>
      {details ? (
        <TraceCollapsible open={open ?? busy} onOpenChange={setOpen}>
          <TraceCollapsibleTrigger className="min-h-6 rounded-sm focus-visible:outline-offset-1">{header}</TraceCollapsibleTrigger>
          <TraceCollapsibleContent className="mt-1 pl-3">
            <Trace className="gap-2.5" aria-live={busy ? "polite" : undefined}>
              <TraceAttempts turn={turn} />
              {steps.map((step, index) => (
                <Fragment key={index}>
                  {index === firstOutput && chat}
                  {step.image && <TraceAttempts turn={turn} image={step.image} />}
                  <OperationLine step={step.image ? { ...step, target: targets?.get(step.image) ?? step.target } : step} />
                </Fragment>
              ))}
              {firstOutput < 0 && chat}
              {!steps.some(step => step.image === pending) && <TraceAttempts turn={turn} image={pending} />}
              {(!!turn.retries?.[0] || turn.direction) && usage && (
                <div className="border-t pt-2 text-[11px] text-muted-foreground tabular-nums">
                  <div className="flex items-center justify-between gap-2 font-medium">
                    <span>Total du chat{turn.direction && ", Directeur compris"}</span>
                    {turn.costs && <TraceCost cost={turn.costs.chat} />}
                  </div>
                  {calls} appel{calls === 1 ? "" : "s"} de chat · {tokens ?? 0} tokens
                </div>
              )}
              {legacyCosts && <p className="text-[11px]">Seul le total a été enregistré pour cette demande.</p>}
              <TraceLinks turn={turn} />
            </Trace>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      ) : header}
    </Trace>
  );
}
