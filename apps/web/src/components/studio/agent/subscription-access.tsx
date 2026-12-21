import { useContext } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Sparkles } from "lucide-react";
import {
  connectedPersonalProvider, defaultOptionsByProvider, providerNames, providerForModel, studioOnly, type AgentOptions, type ProviderConnections,
} from "@my-better-t-app/backend/agent/models";
import { BillingContext } from "@/components/subscription/access";
import { TopupLink } from "@/components/subscription/topup-link";
import { Button } from "@/components/ui/button";
import { availableQuota, insufficientQuota } from "@/lib/comic/agent/limits";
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
  const chatLow = insufficientQuota(sub, chat);
  const imageLow = insufficientQuota(sub, image);
  const chatLocked = sub.tier === "pro" && studioOnly(chat);
  const imageLocked = sub.tier === "pro" && studioOnly(image);
  const locked = chatLocked || imageLocked;
  const low = chatLow || imageLow;
  const trame = [chat, image].some(model => providerForModel(model) === "trame");
  const recharge = !locked && !!sub.packs?.length && trame && (low || availableQuota(sub) <= 5);
  if (!locked && !low && !recharge) return null;
  const target = locked ? "trame" : connectedPersonalProvider(connections);
  const affected = low && chatLow !== imageLow ? (chatLow ? "Assistant" : "Images") : undefined;

  return (
    <div className="shrink-0 space-y-2 border-b bg-card px-4 py-2 text-xs">
      {locked && <p role="status" className="leading-4 text-primary">Votre sélection contient un modèle réservé à Trame Studio.</p>}
      {low && <p role="status" className="leading-4 text-primary">
        {chatLow && imageLow ? "Quota Trame insuffisant pour ces modèles." : chatLow
          ? "Quota Trame insuffisant pour ce modèle de conversation." : "Quota Trame insuffisant pour ce modèle d’illustration."}
      </p>}
      {recharge && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!low && <p role="status">Quota Trame presque épuisé.</p>}
          <TopupLink />
        </div>
      )}
      {(locked || low) && <div className="flex flex-wrap items-center justify-between gap-2">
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
        <Link to="/settings" search={{ section: "subscription" }} target="_blank" rel="noopener" className="text-[11px] text-primary underline">
          {sub.tier === "pro" ? "Passer à Studio" : "Mon abonnement"}
        </Link>
      </div>}
    </div>
  );
}
