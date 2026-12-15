import { imageModels, providerNames, type ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { ConnectProvider } from "./connections";
import type { OpenConnections, Turn } from "./types";

export function money(cost: number) {
  return Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD", maximumFractionDigits: 4 }).format(cost);
}

type Props = {
  turn: Turn;
  count: number;
  busy: boolean;
  invalid: boolean;
  retouch: boolean;
  connections: ProviderConnections;
  openConnections: OpenConnections;
  confirm: () => void;
};

export function Approval({ turn, count, busy, connections, openConnections, confirm, invalid, retouch }: Props) {
  if (!count) return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/40 p-3 sm:px-6">
      <span className="text-xs text-muted-foreground">{invalid ? "Complétez les champs retenus." : "Aucune image à générer"}</span>
      <Button variant="brand" disabled={busy || invalid} className="rounded-md font-semibold" onClick={confirm}>
        Continuer sans génération
      </Button>
    </div>
  );
  const model = imageModels[turn.settings.imageModel as keyof typeof imageModels];
  const provider = model?.provider ?? "openrouter";
  const connected = connections[provider];
  return (
    <div className="@container shrink-0 border-t bg-muted/40">
      <div className="flex flex-col gap-3 px-3 py-3 @lg:flex-row @lg:items-center @lg:justify-between @lg:px-6 @lg:py-4">
        <div className="space-y-1">
          <div className="flex flex-wrap justify-between gap-x-2 text-xs @lg:justify-start">
            <span>Estimation</span>
            <span className="font-mono font-semibold tabular-nums">
              {turn.imagePrice !== undefined ? "≈ " + money(turn.imagePrice * count) : "Coût variable"}
            </span>
          </div>
          <p className="text-[11px] leading-4 text-muted-foreground">
            {model ? `${model.label} via ${providerNames[model.provider]}` : turn.settings.imageModel} · hors chat
          </p>
          {retouch && <p className="text-[11px] leading-4 text-muted-foreground">Chaque retouche transmet son image source au fournisseur.</p>}
          {!connected && (
            <ConnectProvider provider={provider} openConnections={openConnections}>
              Connecter le fournisseur d’illustrations
            </ConnectProvider>
          )}
          {invalid && <p role="alert" className="text-xs text-destructive">Complétez les champs vides avant de valider.</p>}
        </div>
        <Button
          variant="brand"
          disabled={busy || !connected || invalid}
          className="rounded-md font-semibold disabled:shadow-none @lg:h-9 @lg:px-4"
          onClick={confirm}
        >
          Valider et générer {count} image{count === 1 ? "" : "s"}
        </Button>
      </div>
    </div>
  );
}
