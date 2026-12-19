import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { ArrowUpRight, LocateFixed } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActivityStep } from "@/lib/comic/agent/activity";
import { TraceCanvas, type CanvasTarget } from "./trace-canvas";
import type { traceTargets } from "./trace-targets";

type Action = { title: string; target?: CanvasTarget; open?: () => void };
type Trace = {
  action: (step: ActivityStep) => Action | undefined;
  changes: ReturnType<typeof traceTargets>["changes"];
  card: (index: number) => void;
};

export const TraceActions = createContext<Trace | null>(null);

export function TraceAction({ action, className, children }: {
  action?: Action; className?: string; children: ReactNode;
}) {
  const canvas = useContext(TraceCanvas);
  const cleanup = useRef<() => void>(undefined);
  function clear() {
    cleanup.current?.();
    cleanup.current = undefined;
  }
  useEffect(() => clear, []);
  const target = action?.target;
  if (!action || (!action.open && !(canvas && target))) return <div className={className}>{children}</div>;
  const Icon = target ? LocateFixed : ArrowUpRight;
  function hover() {
    clear();
    if (canvas && target) cleanup.current = canvas.hover(target);
  }
  return (
    <button type="button" title={action.title}
      className={cn("relative flex w-full min-w-0 cursor-pointer rounded-md pr-5 text-left hover:bg-accent/70 focus-visible:bg-accent/70 focus-visible:outline-ring", className)}
      onClick={() => {
        clear();
        if (target) canvas?.visit(target);
        else action.open?.();
      }}
      onMouseEnter={hover} onMouseLeave={clear} onFocus={hover} onBlur={clear}>
      {children}
      <Icon aria-hidden className="absolute top-0.5 right-0 size-3.5 text-primary" />
      <span className="sr-only">{action.title}</span>
    </button>
  );
}
