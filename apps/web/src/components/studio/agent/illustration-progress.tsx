import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { estimatedIllustrationFraction, illustrationDurationMs } from "@/lib/comic/agent/illustration-progress";
import { Elapsed } from "./operation-line";
import { useAgentOwner } from "./studio-agent";
import type { Turn } from "./types";
import "./illustration-progress.css";

type Illustration = {
  image: number;
  model: string;
  turns: Turn[];
};

function IllustrationEstimate({ image, startedAt, model, turns }: Illustration & { startedAt: number }) {
  const owner = useAgentOwner();
  // Keep the pace stable if the reader loads older messages during generation.
  const [durationMs] = useState(() => illustrationDurationMs(turns, model, owner));
  const estimate = useCallback(() => Math.round(
    100 * estimatedIllustrationFraction(Date.now() - startedAt, durationMs),
  ), [startedAt, durationMs]);
  const [percent, setPercent] = useState(estimate);

  useEffect(() => {
    const timer = setInterval(() => setPercent(estimate()), 250);
    return () => clearInterval(timer);
  }, [estimate]);

  return (
    <span
      role="progressbar"
      aria-label={`Progression estimée de l’image ${image}`}
      aria-valuenow={percent}
      title="Progression estimée"
      className="flex items-center gap-0.5 text-sm font-medium tabular-nums"
    >
      <span className="text-[clamp(1.5rem,20cqw,2.25rem)] leading-none font-semibold tracking-tight">{percent}</span> %
    </span>
  );
}

type Props = Illustration & { startedAt?: number; total: number; target?: string };

export function IllustrationProgress({ total, target, startedAt, ...props }: Props) {
  return (
    <Card className="@container size-full gap-0 rounded-md border py-0 ring-0">
      <div className="illustration-preview relative isolate flex min-h-0 flex-1 flex-col items-center justify-center gap-1 overflow-hidden bg-accent">
        <span aria-hidden className="illustration-sheen absolute inset-0 -z-10" />
        {startedAt === undefined ? <Sparkles aria-hidden className="size-6" /> : (
          <IllustrationEstimate key={startedAt} startedAt={startedAt} {...props} />
        )}
        <span aria-hidden className="text-[11px] leading-4 font-medium">
          {total === 1 ? "Génération…" : `Image ${props.image} sur ${total}`}
        </span>
      </div>
      <div className="flex min-h-6 items-center gap-1 px-1.5 py-1 text-[clamp(10px,8cqw,11px)] leading-4">
        <div role="status" className="min-w-0 flex-1 truncate" title={target}>
          <span className="sr-only">
            {total === 1 ? "Génération de l’image…" : `Génération de l’image ${props.image} sur ${total}…`}
          </span>
          {target && <span>{target}</span>}
        </div>
        {startedAt !== undefined && <Elapsed key={startedAt} startedAt={startedAt} />}
      </div>
    </Card>
  );
}
