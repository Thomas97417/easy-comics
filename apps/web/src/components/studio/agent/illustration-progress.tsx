import { useCallback, useEffect, useState } from "react";
import { Image, Sparkles } from "lucide-react";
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
      className="flex items-center gap-1 text-lg font-medium tabular-nums"
    >
      <span className="text-4xl font-semibold tracking-tight">{percent}</span> %
    </span>
  );
}

type Props = Illustration & { startedAt?: number; total: number; target?: string };

export function IllustrationProgress({ total, target, startedAt, ...props }: Props) {
  return (
    <Card className="gap-0 rounded-xl border py-0 ring-0">
      <div className="illustration-preview relative isolate grid h-24 place-items-center overflow-hidden bg-accent">
        <span aria-hidden className="illustration-sheen absolute inset-0 -z-10" />
        {startedAt === undefined ? <Sparkles aria-hidden className="size-7" /> : (
          <IllustrationEstimate key={startedAt} startedAt={startedAt} {...props} />
        )}
      </div>
      <div className="flex items-start gap-2 px-3 py-2.5 leading-4">
        <Image aria-hidden className="size-4 shrink-0 text-primary" />
        <div role="status" className="min-w-0 flex-1">
          <p className="font-medium">
            {total === 1 ? "Génération de l’image…" : `Génération de l’image ${props.image} sur ${total}…`}
          </p>
          {target && <p className="mt-0.5 text-[11px] text-muted-foreground">{target}</p>}
        </div>
        {startedAt !== undefined && <Elapsed key={startedAt} startedAt={startedAt} />}
      </div>
    </Card>
  );
}
