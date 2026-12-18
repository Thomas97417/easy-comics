import { useMemo, useState } from "react";
import type { AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { reviewPlan } from "@my-better-t-app/backend/agent/review";
import type { Turn } from "./types";

export type PlanReview = ReturnType<typeof reviewPlan> & {
  decide?: (keys: string[], accept: boolean) => void;
  edit?: {
    preview: (excluded: string[]) => ReturnType<typeof reviewPlan>;
    save: (excluded: string[]) => void;
  };
};

export function usePlanReview(active?: Turn) {
  const pending = active?.status === "approval" || active?.status === "ready" ? active : undefined;
  const [dialog, setDialog] = useState<string>();
  const [choices, setChoices] = useState<{ stage: string; excluded: string[] }>();
  // Approval can compact the plan. A ready result has a new set of command indices.
  const stage = pending ? pending._id + ":" + pending.status : "";
  const excluded = choices?.stage === stage ? choices.excluded : undefined;
  const json = pending?.plan;
  const source = pending?.storyboardSource;
  const original = useMemo<AgentPlan | undefined>(() => json ? JSON.parse(json) : undefined, [json]);
  const review = useMemo(() => original && reviewPlan(original, source, excluded), [original, source, excluded]);

  return {
    original,
    excluded,
    review: original && review && {
      ...review,
      open: dialog === stage,
      setOpen: (open: boolean) => setDialog(open ? stage : undefined),
      decide: (keys: string[], accept: boolean) => setChoices({ stage, excluded: review.choose(keys, accept) }),
      edit: {
        preview: (excluded: string[]) => reviewPlan(original, source, excluded),
        save: (excluded: string[]) => setChoices({ stage, excluded }),
      },
    },
  };
}
