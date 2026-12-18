import { MessageSquareText } from "lucide-react";
import type { Charge } from "@my-better-t-app/backend/agent/costs";
import { CompactCount } from "@/components/compact-count";
import { TraceDescription, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import { chargeLabel } from "@/lib/comic/agent/costs";
import type { Turn } from "./types";

export function TraceCost({ cost }: { cost: Charge }) {
  return (
    <TraceDescription className="max-w-[48%] text-right text-[11px] font-medium text-foreground">
      <span className="sr-only">Coût </span>{chargeLabel(cost)}
    </TraceDescription>
  );
}

export function ChatUsage({ turn }: { turn: Turn }) {
  const { calls, tokens, costs, status } = turn;
  const chat = costs?.chat;
  const counters = (!!calls || !!tokens) && (
    <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] leading-4 tabular-nums">
      {!!calls && <span><CompactCount count={calls} /> appel{calls > 1 ? "s" : ""} de chat</span>}
      {!!calls && !!tokens && <span aria-hidden="true">·</span>}
      {!!tokens && <span><CompactCount count={tokens} /> tokens</span>}
    </div>
  );
  if (!chat || (status === "planning" && chat !== "included" && !chat.known && chat.amount === 0)) return counters;
  return (
    <>
      <TraceLine className="w-full gap-1.5">
        <TraceIcon><MessageSquareText /></TraceIcon>
        <TraceTitle className="flex-1">Chat</TraceTitle>
        <TraceCost cost={chat} />
      </TraceLine>
      {counters && <div className="-mt-1 pl-5">{counters}</div>}
    </>
  );
}
