import { useState } from "react";
import { useMutation } from "convex/react";
import { Check, CircleAlert, Eye, LoaderCircle, RotateCw, X } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { providerForModel, type ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { TopupLink } from "@/components/subscription/topup-link";
import { Button } from "@/components/ui/button";
import { TurnModel, useTurnModel } from "./turn-model";
import { useTurnProvider } from "./studio-agent";
import { ConnectProvider } from "./connections";
import type { OpenConnections, Turn } from "./types";
import type { useProposal } from "./use-proposal";
import { planningSteps } from "./work-plan";

type Props = {
  turn: Turn;
  imageCount: number;
  busy: boolean;
  connections: ProviderConnections;
  openConnections: OpenConnections;
  run: (action: () => Promise<unknown>) => void;
  proposal: Pick<ReturnType<typeof useProposal>, "working" | "dismiss" | "loading" | "failure" | "showing" | "showPreview" | "apply" | "review">;
};

export function TurnActivity({ turn, imageCount, busy, connections, openConnections, run, proposal }: Props) {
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
  const error = ready ? proposal.failure : failed ? turn.error : undefined;
  const hasChanges = ready && proposal.review?.count !== 0;
  if (inProgress || (ready && !proposal.apply)) return null;

  return (
    <div className="space-y-2.5">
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
                    ? `La reprise réutilise ${turn.retryPages} pages existantes comme contexte.`
                    : "La reprise réutilise la page existante comme contexte."}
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
      {failed && !!turn.savedStages && (
        <p className="text-xs leading-5 text-muted-foreground" role="status">
          {turn.savedStages === 1 ? "1 étape sauvegardée." : `${turn.savedStages} étapes sauvegardées.`}{" "}
          {turn.resumeStep ? `À la reprise, l’agent va ${planningSteps[turn.resumeStep].toLowerCase()}.`
            : "L’agent reprendra à l’étape suivante."}
        </p>
      )}
      {failed && !turn.plan && !turn.savedStages && (turn.pauseRequested || turn.planningUsage) && (
        <p className="text-xs leading-5 text-muted-foreground" role="status">
          Aucune étape validée. La préparation recommencera à partir de la demande d’origine.
        </p>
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
          {imageCount ? "Reprendre la génération" : turn.savedStages ? "Reprendre la préparation" : "Réessayer"}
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
