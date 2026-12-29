import { useState } from "react";
import { Check, ChevronDown, Circle, CircleAlert, CircleDashed, ListChecks, LoaderCircle, Pause, X } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { workPlan, type WorkStep } from "./work-plan";

const states = {
  done: [Check, "Terminé", "bg-brand/10 text-primary"],
  running: [LoaderCircle, "En cours", "text-primary motion-safe:animate-spin"],
  waiting: [Pause, "En attente", "bg-accent text-accent-foreground"],
  next: [CircleDashed, "À venir", "text-muted-foreground/70"],
  stopped: [X, "Interrompu", "text-muted-foreground"],
  error: [CircleAlert, "Échec", "text-destructive"],
} as const;

function Step({ label, state, detail }: WorkStep) {
  const [Icon, title, style] = states[state];
  const active = state === "running" || state === "waiting";
  return (
    <li className={cn("flex items-center gap-2 text-xs leading-4 text-muted-foreground",
      active && "font-medium text-foreground", state === "error" && "text-destructive")}>
      <Icon aria-hidden className={cn("size-4 shrink-0 rounded-full p-0.5", style)} />
      <span className="min-w-0 flex-1">{label}<span className="sr-only"> · {title}</span></span>
      {detail && <span className={cn("text-[11px] tabular-nums", active && "text-primary")}>{detail}</span>}
    </li>
  );
}

type Args = Parameters<typeof workPlan>;
export function WorkPlanPanel({ turn, plan, proposal }: { turn: Args[0]; plan?: Args[1]; proposal?: Args[2] }) {
  const [open, setOpen] = useState<boolean>();
  const steps = workPlan(turn, plan, proposal);
  if (!steps.length) return null;
  const done = steps.filter(s => s.state === "done").length;
  const completed = turn.status === "applied" || turn.status === "dismissed";
  const active = steps.find(s => s.state === "running" || s.state === "waiting" || s.state === "error");
  const expanded = open ?? (!completed && turn.status !== "planning" && turn.status !== "drawing");
  return (
    <Collapsible open={expanded} onOpenChange={setOpen} className="rounded-lg border bg-muted/25 px-3 py-2.5">
      <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-2 rounded-sm text-left text-xs font-semibold focus-visible:outline-ring">
        <ListChecks className="size-4 text-primary" aria-hidden />
        <span className="flex-1">Plan de travail</span>
        <span className="font-medium text-muted-foreground tabular-nums">{done}/{steps.length}</span>
        <ChevronDown aria-hidden className="size-3.5 text-muted-foreground group-aria-expanded:rotate-180" />
      </CollapsibleTrigger>
      <div aria-live="polite" aria-atomic className={cn("mt-1 flex items-center gap-1.5 text-xs text-muted-foreground",
        (expanded || !active) && "sr-only")}>
        {active && <><Circle aria-hidden className="size-1.5 fill-current" />{active.label} · {active.detail ?? states[active.state][1]}</>}
      </div>
      <CollapsibleContent>
        <ol className="mt-2.5 space-y-2 border-t pt-2.5">
          {steps.map((step, index) => <Step key={`${index}-${step.label}`} {...step} />)}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  );
}
