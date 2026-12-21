import { useEffect, useState } from "react";
import { estimatedIllustrationFraction, illustrationDurationMs } from "@/lib/comic/agent/illustration-progress";
import { useAgentOwner } from "./studio-agent";
import type { Turn } from "./types";

type Props = {
  done: number;
  total: number;
  startedAt?: number;
  model: string;
  turns: Turn[];
};

function CurrentIllustration({ done, total, startedAt, model, turns }: Required<Props>) {
  const owner = useAgentOwner();
  // Keep the pace stable if the reader loads older messages during generation.
  const [durationMs] = useState(() => illustrationDurationMs(turns, model, owner));
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  const fraction = estimatedIllustrationFraction(now - startedAt, durationMs);
  return (
    <span
      aria-hidden="true"
      className="absolute inset-y-0 bg-brand/40 bg-[repeating-linear-gradient(120deg,transparent_0_3px,var(--brand)_3px_5px)] motion-safe:transition-[width] motion-safe:duration-250 motion-safe:ease-linear"
      style={{ left: `${100 * done / total}%`, width: `${100 * fraction / total}%` }}
    />
  );
}

export function IllustrationProgress(props: Props) {
  const { done, total, startedAt } = props;
  return (
    <div className="relative h-1 w-full overflow-hidden rounded-full">
      <progress
        aria-label="Progression des illustrations"
        className="block size-full appearance-none bg-border accent-brand [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-brand"
        value={done}
        max={total}
      />
      {startedAt !== undefined && done < total && (
        <CurrentIllustration key={startedAt} {...props} startedAt={startedAt} />
      )}
    </div>
  );
}
