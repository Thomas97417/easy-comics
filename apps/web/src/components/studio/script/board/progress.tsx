import { CircleCheck, CircleDashed, CircleDot } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Board } from "./use-board";

type Status = ReturnType<Board["progress"]>;

export function Progress({ status, compact }: { status: Status; compact?: boolean }) {
  if (!status) return null;
  const Icon = status === "À développer" ? CircleDashed : status === "Scène créée" ? CircleDot : CircleCheck;
  return (
    <span title={status} className={cn("inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium",
      Icon === CircleDashed ? "text-muted-foreground" : Icon === CircleDot ? "text-primary" : "text-emerald-700 dark:text-emerald-400")}>
      <Icon className="size-3.5" />
      <span className={cn(compact && "sr-only")}>{status}</span>
    </span>
  );
}
