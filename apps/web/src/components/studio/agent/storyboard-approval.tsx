import { providerForModel, providerNames, type ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { ArrowRight } from "lucide-react";
import { TopupLink } from "@/components/subscription/topup-link";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { percent } from "@/components/subscription/usage";
import { money } from "@/lib/comic/agent/costs";
import { lowQuotaPercent } from "@/lib/comic/agent/limits";
import { TurnModel, useTurnModel } from "./turn-model";
import { ConnectProvider } from "./connections";
import type { OpenConnections, Turn } from "./types";

type Props = {
  turn: Turn;
  imageModel: string;
  setImageModel: (value: string) => void;
  count: number;
  busy: boolean;
  invalid: boolean;
  retouch: boolean;
  sequence: boolean;
  director?: boolean;
  setDirector: (enabled: boolean) => void;
  connections: ProviderConnections;
  openConnections: OpenConnections;
  confirm: () => void;
};

export function Approval({
  turn, imageModel, setImageModel, count, busy, connections, openConnections, confirm, invalid, retouch,
  sequence, director, setDirector,
}: Props) {
  const { locked, insufficient, projectedRemaining, sub } = useTurnModel(turn, imageModel, count);
  if (!count) return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/40 p-3 sm:px-6">
      <span className="text-xs text-muted-foreground">{invalid ? "Complétez les champs retenus." : "Aucune image à générer"}</span>
      <Button variant="brand" disabled={busy || invalid} className="rounded-md font-semibold" onClick={confirm}>
        Continuer sans image
      </Button>
    </div>
  );
  const provider = providerForModel(imageModel);
  const chat = providerForModel(turn.settings.chatModel);
  const connected = connections[provider];
  return (
    <div className="@container shrink-0 border-t bg-muted/40">
      <div className="flex flex-col gap-3 px-3 py-3 @lg:flex-row @lg:items-center @lg:justify-between @lg:px-6 @lg:py-4">
        <div className="min-w-0 space-y-1">
          <ImageEstimate turn={turn} imageModel={imageModel} count={count} />
          <TurnModel image value={imageModel} change={setImageModel} connections={connections} busy={busy} />
          {projectedRemaining !== undefined && projectedRemaining <= lowQuotaPercent && (
            <p role="status" className="text-xs text-primary">
              {projectedRemaining === 0 ? "Cette génération pourrait épuiser le quota Trame." :
                sub?.topup ? `Solde estimé après génération, recharges comprises · ${percent(projectedRemaining)} du quota mensuel.` :
                `Il resterait environ ${percent(projectedRemaining)} du quota partagé avec l’assistant.`}
            </p>
          )}
          {insufficient && (
            <p role="status" className="text-xs text-primary">
              Quota Trame insuffisant. Retirez des images ou sélectionnez un autre modèle ci-dessus.
            </p>
          )}
          {insufficient && !!sub?.packs?.length && <TopupLink />}
          {retouch && <p className="text-[11px] leading-4 text-muted-foreground">Chaque retouche transmet son image source au fournisseur.</p>}
          {sequence && <p className="text-[11px] leading-4 text-muted-foreground">
            Les cases déjà dessinées peuvent servir de références pour les personnages et les décors suivants.
          </p>}
          {director !== undefined && (
            <div className="space-y-1 pt-1.5">
              <label className="flex w-fit cursor-pointer items-center gap-2 text-xs font-medium">
                <Switch aria-label="Vérifier le rendu avec le Directeur" checked={director} disabled={busy} onCheckedChange={setDirector} />
                Vérifier le rendu avec le Directeur
              </label>
              <p className="max-w-prose text-[11px] leading-4 text-muted-foreground">
                Si vous activez cette option, {providerNames[chat]} reçoit les références, les illustrations et les pages visibles pour vérifier les raccords et ajuster les calques.
                {" "}Le nombre d’appels dépend du rendu. Chaque appel {chat === "trame" ? "utilise votre quota" : "peut être facturé en plus"}.
              </p>
            </div>
          )}
          {!connected && (
            <ConnectProvider provider={provider} openConnections={openConnections}>
              Connecter le fournisseur d’illustrations
            </ConnectProvider>
          )}
          {invalid && <p role="alert" className="text-xs text-destructive">Complétez les champs vides avant de valider.</p>}
        </div>
        <Button
          variant="brand"
          disabled={busy || !connected || locked || insufficient || invalid}
          className="rounded-md font-semibold disabled:shadow-none @lg:h-9 @lg:px-4"
          onClick={confirm}
        >
          Générer {count} image{count === 1 ? "" : "s"} <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export function ImageEstimate({ turn, imageModel, count }: Pick<Props, "turn" | "imageModel" | "count">) {
  const { locked, estimate } = useTurnModel(turn, imageModel, count);
  const provider = providerForModel(imageModel);
  const price = imageModel === turn.settings.imageModel ? turn.imagePrice : undefined;
  if (!count) return <span role="status" className="text-xs text-muted-foreground">Aucune image à générer</span>;
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 text-xs" aria-live="polite">
      <span>Estimation</span>
      <span className="font-mono text-sm font-semibold tabular-nums">
        {provider === "trame"
          ? locked ? "Trame Studio requis" : estimate ? "≈ " + percent(estimate) + " du quota Trame" : "Abonnement requis"
          : price !== undefined ? "≈ " + money(price * count) : "Coût variable"}
      </span>
    </div>
  );
}
