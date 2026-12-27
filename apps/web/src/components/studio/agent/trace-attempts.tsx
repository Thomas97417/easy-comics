import { useState } from "react";
import { usePaginatedQuery } from "convex/react";
import { History } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import {
  TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceIcon, TraceLine, TraceTitle,
} from "@/components/ui/trace";
import { activitySteps, traceModel } from "@/lib/comic/agent/activity";
import { OperationLine } from "./operation-line";
import { DraftActivity } from "./draft-activity";
import { ChatUsage, TraceCost } from "./trace-cost";
import type { Turn } from "./types";

type Props = { turn: Turn; image?: number };

function HistoryList({ turn, image = 0 }: Props) {
  const { results, status, loadMore, isLoading } = usePaginatedQuery(
    api.agent.studio.attempts, { id: turn._id, image }, { initialNumItems: 5 },
  );
  const total = image && turn.operations?.some(op =>
    op.tool === "illustration" && op.image === image && op.cost) ? turn.costs?.images[image - 1] : undefined;
  return (
    <div className="space-y-2 text-[11px] leading-4 text-muted-foreground">
      {results.map(({ number, model, error, planningUsage, operations, activity, locations }) => (
        <div key={number} className="space-y-1.5">
          <div className="font-medium text-foreground">Tentative {number} · échec</div>
          {activitySteps(operations, activity, [], locations).map((step, index) => (
            <OperationLine key={index} step={{ ...step, correctedCommands: undefined }} />
          ))}
          {planningUsage?.draft && <DraftActivity draft={planningUsage.draft} />}
          {planningUsage && <ChatUsage usage={planningUsage} model={model} />}
          {!planningUsage && !operations?.some(op => op.cost) && (
            <div>{traceModel(model)} · Coût non détaillé</div>
          )}
          {error && <p>{error}</p>}
        </div>
      ))}
      {isLoading && <p role="status">Chargement des tentatives…</p>}
      {status === "CanLoadMore" && (
        <Button type="button" variant="ghost" size="sm" onClick={() => loadMore(5)}>Voir la suite</Button>
      )}
      {total && (
        <div className="flex items-center justify-between gap-2 border-t pt-1.5">
          <span>Total de l’illustration, dernier essai compris</span>
          <TraceCost cost={total} />
        </div>
      )}
    </div>
  );
}

export function TraceAttempts({ turn, image = 0 }: Props) {
  const [open, setOpen] = useState(false);
  const count = turn.retries?.[image];
  if (!count) return null;
  return (
    <TraceCollapsible open={open} onOpenChange={setOpen}>
      <TraceCollapsibleTrigger className="min-h-6">
        <TraceLine className="font-medium">
          <TraceIcon><History /></TraceIcon>
          <TraceTitle className="whitespace-normal">
            {image ? `Illustration ${image}` : "Préparation"} · {count} {count === 1 ? "tentative précédente" : "tentatives précédentes"}
          </TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>{open && <HistoryList turn={turn} image={image} />}</TraceCollapsibleContent>
    </TraceCollapsible>
  );
}
