import { useContext } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Sparkles } from "lucide-react";
import {
  connectedPersonalProvider, defaultOptionsByProvider, providerNames, studioOnly, type AgentOptions, type ProviderConnections,
} from "@my-better-t-app/backend/agent/models";
import { BillingContext, planNames } from "@/components/subscription/access";
import { percent, Usage } from "@/components/subscription/usage";
import { Button } from "@/components/ui/button";
import { TrameOfferLink } from "./trame-offer";
import type { OpenConnections } from "./types";

export function SubscriptionLink({ featured = false }: { featured?: boolean }) {
  const billing = useContext(BillingContext);
  if (!billing?.enabled) return null;
  if (featured && !billing.subscription) return <TrameOfferLink />;
  return (
    <Link to="/settings" search={{ section: "subscription" }}
      className="flex items-center justify-between gap-2 rounded-md border bg-accent px-3 py-2.5 text-xs font-semibold hover:underline">
      <Sparkles aria-hidden="true" className="size-4 text-primary" />
      {billing.subscription ? "Gérer mon abonnement" : "Découvrir Trame sans clé API"}
      <ArrowUpRight aria-hidden="true" className="ml-auto size-4" />
    </Link>
  );
}

export function SubscriptionAccess({ connections, settings, change, openConnections, disabled }: {
  connections: ProviderConnections;
  settings: AgentOptions;
  change: (patch: Partial<AgentOptions>) => void;
  openConnections: OpenConnections;
  disabled: boolean;
}) {
  const sub = useContext(BillingContext)?.subscription;
  if (!sub) return null;
  const chat = settings.chatModel;
  const image = settings.imageModel;
  const chatLow = sub.chatAvailable[chat] === false;
  const imageLow = image in sub.imageRates && sub.images < sub.imageRates[image];
  const chatLocked = sub.tier === "pro" && studioOnly(chat);
  const imageLocked = sub.tier === "pro" && studioOnly(image);
  const locked = chatLocked || imageLocked;
  const managed = chat in sub.chatAvailable && image in sub.imageRates;
  const low = chatLow || imageLow;
  const target = !locked && (low || managed) ? connectedPersonalProvider(connections) : "trame";
  const affected = low && chatLow !== imageLow ? (chatLow ? "Assistant" : "Images") : undefined;

  return (
    <details open={locked || low || undefined} className="group shrink-0 border-b bg-card text-xs">
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-2 hover:bg-muted/50">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Sparkles aria-hidden="true" className="size-3.5 text-primary" /> {planNames[sub.tier]}
        </span>
        <span className="text-[11px] text-muted-foreground tabular-nums group-open:hidden">
          Assistant {percent(sub.chat)} · Images {percent(sub.images)}
        </span>
        <span className="hidden text-[11px] text-muted-foreground group-open:inline">Restant cette semaine</span>
      </summary>
      <div className="space-y-2 px-4 pb-2">
        <Usage subscription={sub} compact />
        {locked && <p role="status" className="leading-4 text-primary">Votre sélection contient un modèle réservé à Trame Studio.</p>}
        {low && <p role="status" className="leading-4 text-primary">
          {chatLow && imageLow ? "Limites insuffisantes pour ces modèles." : chatLow
            ? "Limite insuffisante pour ce modèle de conversation." : "Limite insuffisante pour ce modèle d’illustration."}
        </p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="outline" size="sm" className="rounded-md text-[11px]" disabled={disabled}
            onClick={() => {
              if (!target) return openConnections();
              const { chatModel, imageModel } = defaultOptionsByProvider[target];
              if (locked) change({ ...(chatLocked && { chatModel }), ...(imageLocked && { imageModel }) });
              else if (affected === "Images") change({ imageModel });
              else if (affected === "Assistant") change({ chatModel });
              else change({ chatModel, imageModel });
            }}>
            {locked ? "Utiliser les modèles Pro" : target ? (affected ? affected + " via " : "Utiliser ") + providerNames[target] : "Connecter mon fournisseur"}
          </Button>
          <Link to="/settings" search={{ section: "subscription" }} className="text-[11px] text-primary underline">
            {(locked || low) && sub.tier === "pro" ? "Passer à Studio" : "Mon abonnement"}
          </Link>
        </div>
      </div>
    </details>
  );
}
