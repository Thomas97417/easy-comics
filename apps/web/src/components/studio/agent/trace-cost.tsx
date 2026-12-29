import { MessageSquareText } from "lucide-react";
import type { Charge } from "@my-better-t-app/backend/agent/costs";
import type { PlanningUsage } from "@my-better-t-app/backend/agent/activity";
import { CompactCount } from "@/components/compact-count";
import {
  TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle,
} from "@/components/ui/trace";
import { chargeLabel } from "@/lib/comic/agent/costs";
import { traceModel } from "@/lib/comic/agent/activity";
import type { Turn } from "./types";

export function TraceCost({ cost }: { cost: Charge }) {
  return (
    <TraceDescription className="ml-auto max-w-[48%] text-right text-[11px] font-medium text-foreground">
      <span className="sr-only">Coût </span>{chargeLabel(cost)}
    </TraceDescription>
  );
}

const seconds = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export function TraceDuration({ ms }: { ms: number }) {
  return <TraceDescription className="text-[11px]">
    {ms < 1000 ? `${ms || "< 1"} ms` : `${seconds.format(ms / 1000)} s`}
  </TraceDescription>;
}

export function ChatUsage({ turn, usage, model }: { turn?: Turn; usage?: PlanningUsage; model?: string }) {
  // The legacy total includes the Director and all retries. Never attribute it to a new attempt.
  if (!usage && turn?.retries?.[0]) return null;
  const { calls, tokens } = usage ?? turn ?? {};
  const chat = usage?.cost ?? turn?.costs?.chat;
  const counters = (!!calls || !!tokens) && (
    <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] leading-4 tabular-nums">
      {!!calls && <span><CompactCount count={calls} /> appel{calls > 1 ? "s" : ""} de chat</span>}
      {!!calls && !!tokens && <span aria-hidden="true">·</span>}
      {!!tokens && <span><CompactCount count={tokens} /> tokens</span>}
    </div>
  );
  const pending = turn?.status === "planning" && chat && chat !== "included" && !chat.known && chat.amount === 0;
  if (!chat || pending) return <div>{model && <div className="text-[11px]">{traceModel(model)}</div>}{counters}</div>;
  return (
    <div className="w-full! min-w-0 flex-col">
      <TraceLine className="w-full flex-wrap gap-x-1.5 gap-y-0.5">
        <TraceIcon><MessageSquareText /></TraceIcon>
        <TraceTitle className="flex-[1_1_6rem] whitespace-normal">
          {usage ? "Total préparation" : turn?.direction ? "Total du chat" : "Chat"}
        </TraceTitle>
        {usage?.durationMs !== undefined && <TraceDuration ms={usage.durationMs} />}
        <TraceCost cost={chat} />
      </TraceLine>
      <div className="mt-0.5 pl-5 text-[11px] leading-4 text-muted-foreground">
        {usage?.detail && <div>{usage.detail}</div>}
        {model && <div>{traceModel(model)}</div>}
        {counters}
      </div>
    </div>
  );
}

export function TraceTechnical({ turn }: { turn: Turn }) {
  const tools = turn.operations?.filter(op => op.tool !== "illustration" && op.toolCall).length ?? 0;
  return (
    <TraceCollapsible className="border-t pt-1.5">
      <TraceCollapsibleTrigger className="min-h-6 text-xs">Détails techniques</TraceCollapsibleTrigger>
      <TraceCollapsibleContent className="mt-1 space-y-2 pl-3 text-[11px]">
        <ChatUsage turn={turn} usage={turn.planningUsage} model={turn.settings.chatModel} />
        {tools > 0 && <div>{tools} appel{tools > 1 ? "s" : ""} d’outil</div>}
        {(!!turn.retries?.[0] || turn.direction) && (
          <div className="border-t pt-2 tabular-nums">
            <div className="flex items-center justify-between gap-2 font-medium">
              <span>Total du chat{turn.direction && ", Directeur compris"}</span>
              {turn.costs && <TraceCost cost={turn.costs.chat} />}
            </div>
            {turn.calls} appel{turn.calls === 1 ? "" : "s"} de chat · {turn.tokens ?? 0} tokens
          </div>
        )}
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}
