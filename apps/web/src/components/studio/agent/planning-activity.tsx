import { Fragment, useContext, useState } from "react";
import { CircleAlert, ListChecks, LoaderCircle, LocateFixed } from "lucide-react";
import {
  Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceIcon, TraceLine, TraceTitle,
} from "@/components/ui/trace";
import { activitySteps, renderSteps } from "@/lib/comic/agent/activity";
import { continuationPage } from "@my-better-t-app/backend/agent/narrative";
import { DraftActivity, liveTitle, PendingTool } from "./draft-activity";
import { Elapsed, OperationLine } from "./operation-line";
import { ChatUsage, TraceDuration, TraceTechnical } from "./trace-cost";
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
  const usage = turn.planningUsage;
  const draft = usage?.draft;
  const preparing = planning || (turn.status === "failed" && !turn.plan);
  const steps = [
    ...activitySteps(turn.operations, turn.activity, turn.costs?.images, turn.trace?.locations),
    ...renderSteps(preview),
  ];
  const count = steps.filter(step => step.status !== "running" && step.status !== "interrupted").length;
  const running = steps.find(step => step.status === "running");
  const busy = planning || !!running;
  const expanded = open ?? (busy || (preparing && !!draft));
  const start = continuationPage(turn.operations);
  const retries = turn.retries?.reduce((sum, n) => sum + n, 0) ?? 0;
  const legacyCosts = !turn.costs && turn.spent > 0 && turn.outputs.length > 0;
  const actions = useContext(TraceActions);
  const canvas = useContext(TraceCanvas);
  const canLocate = canvas && actions && (actions.changes.length > 0 || steps.some(step => actions.action(step)?.target));
  const links = canLocate || turn.trace?.cards.length || turn.trace?.memoryPages;
  const details = !!(steps.length || usage || calls || tokens || turn.costs || legacyCosts || retries || links);
  if (!planning && !details) return null;

  const review = steps.filter(step => step.status === "review" && !step.repair).length;
  const paused = turn.direction?.stage === "paused";
  const interrupted = !turn.pauseRequested && !paused && (turn.status === "failed" ||
    turn.direction?.stage === "failed" || (!turn.direction && steps.some((step) => step.status === "interrupted")));
  const corrections = steps.filter(step => step.repair && step.status === "done").length;
  const failedRepair = steps.find(step => step.repair && (step.status === "review" || step.status === "interrupted"));
  const summary = paused ? "Analyse en pause" : turn.pauseRequested ? "Préparation en pause"
    : failedRepair ? (failedRepair.status === "review" ? "Échec de la correction automatique" : "Correction automatique interrompue")
    : interrupted ? (draft ? "Préparation interrompue" : "Activité interrompue") : !count ? usage?.detail ?? "Détails de l’activité"
    : count === 1 ? "1 étape effectuée" : `${count} étapes effectuées`;
  const firstOutput = !usage && turn.direction ? -1 : steps.findIndex(step =>
    step.tool === "illustration" || step.tool === "directComposition" || step.tool === "compareComposition" || !step.tool);
  const chat = !usage && <ChatUsage turn={turn} />;
  const pending = (turn.outputs?.length ?? 0) + 1;
  const header = (
    <TraceLine status={busy ? "running" : interrupted ? "error" : undefined} className="font-medium">
      <TraceIcon>
        {busy ? <LoaderCircle className="text-primary motion-safe:animate-spin" />
          : interrupted || review ? <CircleAlert className="text-destructive" /> : <ListChecks />}
      </TraceIcon>
      <TraceTitle role={busy ? "status" : undefined} className="whitespace-normal">
        {busy ? liveTitle(turn, expanded, running) : summary}
        {!expanded && !!start && <span className="block text-xs text-primary">Suite après la page {start}</span>}
        {!busy && corrections > 0 && ` · ${corrections} correction${corrections > 1 ? "s" : ""} automatique${corrections > 1 ? "s" : ""}`}
        {!busy && !failedRepair && review > 0 && <span className="text-destructive"> · {review} à revoir</span>}
        {retries > 0 && ` · ${retries} reprise${retries > 1 ? "s" : ""}`}
      </TraceTitle>
      {planning && usage && <Elapsed key={usage.startedAt} startedAt={usage.startedAt} />}
      {interrupted && preparing && usage?.durationMs !== undefined && <TraceDuration ms={usage.durationMs} />}
      {canLocate && (
        <TraceIcon className="text-primary" title="Localiser les éléments sur le canevas"><LocateFixed /></TraceIcon>
      )}
    </TraceLine>
  );

  return (
    <Trace>
      {details ? (
        <TraceCollapsible open={expanded} onOpenChange={setOpen}>
          <TraceCollapsibleTrigger className="min-h-6 rounded-sm focus-visible:outline-offset-1">{header}</TraceCollapsibleTrigger>
          <TraceCollapsibleContent className="mt-1 pl-3">
            <Trace className="gap-2.5" aria-live={busy ? "polite" : undefined}>
              <TraceAttempts turn={turn} />
              {preparing && <TraceLinks turn={turn} />}
              {steps.map((step, index) => (
                <Fragment key={index}>
                  {index === firstOutput && chat}
                  {step.image && <TraceAttempts turn={turn} image={step.image} />}
                  <OperationLine live={planning} step={step.image ? { ...step, target: targets?.get(step.image) ?? step.target } : step} />
                </Fragment>
              ))}
              {firstOutput < 0 && chat}
              {!steps.some(step => step.image === pending) && <TraceAttempts turn={turn} image={pending} />}
              {planning && !!turn.savedStages && (
                <div className="text-xs">{turn.savedStages === 1 ? "1 étape sauvegardée" : `${turn.savedStages} étapes sauvegardées`}</div>
              )}
              {planning && usage?.preparingTool && <PendingTool tool={usage.preparingTool} />}
              {draft && <DraftActivity draft={draft} live={planning} />}
              {!preparing && <TraceLinks turn={turn} />}
              {usage && <TraceTechnical turn={turn} />}
              {legacyCosts && <p className="text-[11px]">Seul le total a été enregistré pour cette demande.</p>}
            </Trace>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      ) : header}
    </Trace>
  );
}
