import { useState } from "react";
import { useMutation } from "convex/react";
import { Check, CircleAlert, Eye, Image, LoaderCircle, RotateCw, X } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { providerForModel, type ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { TopupLink } from "@/components/subscription/topup-link";
import { Button } from "@/components/ui/button";
import { Trace, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import { Elapsed } from "./operation-line";
import { TurnModel, useTurnModel } from "./turn-model";
import { useTurnProvider } from "./studio-agent";
import { ConnectProvider } from "./connections";
import type { OpenConnections, Turn } from "./types";
import type { useProposal } from "./use-proposal";

type Props = {
  turn: Turn;
  imageCount: number;
  target?: string;
  busy: boolean;
  connections: ProviderConnections;
  openConnections: OpenConnections;
  run: (action: () => Promise<unknown>) => void;
  proposal: Pick<ReturnType<typeof useProposal>, "working" | "dismiss" | "loading" | "failure" | "showing" | "showPreview" | "apply" | "review">;
};

export function TurnActivity({ turn, imageCount, target, busy, connections, openConnections, run, proposal }: Props) {
  const resume = useMutation(api.agent.turns.resume);
  const failed = turn.status === "failed";
  const [choice, setChoice] = useState<{ image: boolean; model: string }>();
  const illustrating = turn.status === "drawing" || (failed && !!turn.plan);
  const activeModel = illustrating ? turn.settings.imageModel : turn.settings.chatModel;
  const model = failed && choice?.image === illustrating ? choice.model : activeModel;
  const inProgress = turn.status === "drawing" || turn.status === "planning";
  useTurnProvider(illustrating ? "images" : "chat", failed || inProgress ? model : undefined);
  const provider = providerForModel(model);
  const { locked, insufficient, sub } = useTurnModel(turn, model);
  const connected = connections[provider];
  const ready = turn.status === "ready";
  const done = turn.outputs.length;
  const drawing = turn.operations?.find((op) => op.tool === "illustration" && op.status === "running");
  const error = ready ? proposal.failure : failed ? turn.error : undefined;
  const hasChanges = ready && proposal.review?.count !== 0;
  if (turn.status === "planning" || (ready && !proposal.apply)) return null;

  return (
    <div className="space-y-2.5">
      {turn.status === "drawing" && (
        <Trace role="status">
          <TraceLine status="running" className="w-full font-medium">
            <TraceIcon className="text-primary"><Image /></TraceIcon>
            <TraceTitle className="flex-1">
              {imageCount === 1 ? "Génération de l’image…" : `Génération de l’image ${done + 1} sur ${imageCount}…`}
            </TraceTitle>
            {drawing && <Elapsed key={drawing.startedAt} startedAt={drawing.startedAt} />}
          </TraceLine>
          {target && <span className="pl-5 text-xs text-muted-foreground">{target}</span>}
          <progress
            aria-label="Progression des illustrations"
            className="block h-1 w-full appearance-none overflow-hidden rounded-full bg-border accent-brand [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-brand"
            value={done}
            max={imageCount}
          />
        </Trace>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/25 border-l-2 border-l-destructive bg-destructive/5 px-3 py-2.5"
        >
          <div className="flex items-start gap-2">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-destructive" />
            <div className="space-y-1">
              <p className="text-xs font-semibold">
                {ready
                  ? "Aperçu indisponible"
                  : imageCount
                    ? "Génération interrompue"
                    : "Demande interrompue"}
              </p>
              <p className="text-xs leading-5 text-muted-foreground">{error}</p>
              {!!turn.retryPages && (
                <p className="text-xs leading-5 text-muted-foreground">
                  {turn.retryPages > 1
                    ? `La reprise conserve les ${turn.retryPages} pages de la demande initiale.`
                    : "La reprise conserve la page de la demande initiale."}
                </p>
              )}
              {failed && imageCount > 0 && (
                <p className="text-[11px] leading-4 text-muted-foreground tabular-nums">
                  {done} / {imageCount} images prêtes
                </p>
              )}
            </div>
          </div>
        </div>
      )}
      {hasChanges && (
        <div className="flex flex-wrap gap-2" aria-busy={proposal.loading}>
          <Button
            type="button"
            variant="brand"
            className="rounded-md px-3 font-semibold"
            disabled={busy || proposal.loading}
            onClick={() => proposal.apply?.()}
          >
            {proposal.loading ? <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" /> : <Check aria-hidden="true" />}
            Appliquer
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="h-[calc(--spacing(8)+3px)] rounded-md px-3 font-semibold"
            disabled={busy || proposal.loading}
            onClick={() => run(proposal.dismiss)}
          >
            <X aria-hidden="true" /> Écarter
          </Button>
          {!proposal.showing && !proposal.loading && (
            <Button type="button" variant="outline" className="rounded-md" disabled={busy} onClick={proposal.showPreview}>
              <Eye aria-hidden="true" /> Voir sur le canevas
            </Button>
          )}
        </div>
      )}
      {failed && (
        <TurnModel image={!!turn.plan} value={model} change={(value) => setChoice({ image: !!turn.plan, model: value })}
          connections={connections} busy={busy} />
      )}
      {failed && locked && <p className="text-xs text-primary">Ce modèle nécessite Trame Studio. Choisissez un autre modèle pour reprendre.</p>}
      {failed && insufficient && !!sub?.packs?.length && <TopupLink />}
      {failed && insufficient && <p className="text-xs text-primary">Quota Trame insuffisant pour ce modèle.</p>}
      {failed && (
        <Button
          variant="outline"
          className="w-full justify-start rounded-md px-3 font-semibold"
          disabled={busy || !connected || locked || insufficient}
          onClick={() => run(() => resume({ id: turn._id, model }))}
        >
          <RotateCw aria-hidden="true" className="text-primary" />
          {imageCount ? "Reprendre la génération" : "Réessayer"}
        </Button>
      )}
      {!proposal.working && !hasChanges && (
        <div className="flex flex-col items-start gap-1.5">
          {failed && (!connected || (provider !== "openrouter" && provider !== "trame")) && (
            <ConnectProvider provider={provider} openConnections={openConnections}>
              Gérer les connexions IA
            </ConnectProvider>
          )}
          <Button
            className="h-auto min-h-8 max-w-full cursor-pointer justify-start gap-1.5 rounded-md border-border bg-muted/40 px-3 py-1.5 text-left leading-4 whitespace-normal text-muted-foreground dark:hover:bg-muted"
            variant="ghost"
            size="sm"
            disabled={busy || proposal.loading}
            onClick={() => run(proposal.dismiss)}
          >
            <X aria-hidden="true" />
            <span>Écarter la proposition</span>
          </Button>
        </div>
      )}
    </div>
  );
}
