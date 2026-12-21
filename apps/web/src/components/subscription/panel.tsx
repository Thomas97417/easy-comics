import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAction, useQuery } from "convex/react";
import { ArrowRight, ArrowUpRight, LoaderCircle } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";
import { settingsAction } from "../settings/settings-card";
import { useAgentAccess } from "./access";
import { SubscriptionDetails } from "./details";
import { OfferCover, offerFrame } from "./offer";
import { PlanModels } from "./plan-models";
import { Plans, type Destination } from "./plans";
import { TopupReceipt, Topups } from "./topups";
import { Usage } from "./usage";

export function SubscriptionPanel({ ownerId, checkout, recharge }: { ownerId: string; checkout?: boolean; recharge?: string }) {
  const connection = useAgentAccess(ownerId);
  const offers = useQuery(api.billing.polar.offers);
  const redirect = useAction(api.billing.polar.redirect);
  const [busy, setBusy] = useState<Destination>();
  if (!connection || !offers) return <Skeleton className="h-52 rounded-lg" aria-label="Chargement des offres" />;
  const { billing } = connection;
  const sub = billing?.subscription;
  const studioFactor = billing?.studioMultiplier?.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  const pending = checkout && !sub && !offers.manageOnly;
  const showPlans = !sub && !pending && !offers.manageOnly && billing?.enabled && offers.plans.length > 0;

  async function visit(destination: Destination) {
    if (busy) return;
    setBusy(destination);
    try {
      window.location.assign(await redirect({ destination }));
    } catch (error) {
      setBusy(undefined);
      toast.error(comicActionMessage(error, "Impossible d’ouvrir Polar pour le moment."));
    }
  }

  const portal = offers.portal && (
    <Button className={settingsAction} variant={sub ? "brand" : "outline"} disabled={!!busy} onClick={() => void visit("portal")}>
      {busy === "portal" ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <ArrowUpRight aria-hidden="true" />}
      {sub ? "Gérer mon abonnement" : "Ouvrir le portail Polar"}
    </Button>
  );

  return (
    <div className="space-y-6">
      {recharge && <TopupReceipt checkoutId={recharge} />}
      {sub ? (
        <section className={cn(offerFrame, "@container me-1")}>
          <OfferCover tier={sub.tier} />
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5 sm:px-6">
            <p className="text-sm">
              {sub.canceling ? "Accès jusqu’au " : "Prochaine échéance le "}
              <strong>{new Date(sub.expiresAt).toLocaleDateString("fr-FR", { dateStyle: "long" })}</strong>
            </p>
            {portal}
          </div>
          <div className="space-y-5 p-5 sm:p-6">
            <section aria-label="Quota mensuel" className="space-y-4">
              <h3 className="comic-type section-title text-xl">Quota mensuel Trame</h3>
              <Usage subscription={sub} />
              <p className="text-sm leading-5 text-muted-foreground">
                Le portail Polar vous permet de changer d’offre, de consulter vos factures ou de résilier.
              </p>
            </section>
            <PlanModels tier={sub.tier} />
          </div>
        </section>
      ) : showPlans ? (
        <Plans plans={offers.plans} studioFactor={studioFactor} busy={busy} visit={visit} portal={portal} />
      ) : (
        <div className="space-y-3 rounded-md border bg-muted/40 p-5 text-sm leading-6">
          <h2 className="comic-type section-title text-xl">Abonnement Trame</h2>
          {offers.manageOnly ? (
            <p role="status">L’accès aux modèles Trame est suspendu. Vérifiez l’état de votre abonnement dans le portail Polar.</p>
          ) : pending ? (
            <p role="status">
              En attente de la confirmation de Polar. Votre abonnement s’affichera ici dès sa validation.
              Si l’attente se prolonge, vérifiez votre achat dans le portail Polar avant de réessayer.{" "}
              <Link to="/settings" search={{ section: "subscription" }} replace className="font-medium text-primary underline">
                Revenir aux offres
              </Link>
            </p>
          ) : <p>Les abonnements sont momentanément indisponibles.</p>}
          {portal}
        </div>
      )}

      {(!!sub?.packs?.length || offers.hasTopups) && <Topups subscription={sub} />}

      {sub?.tier === "pro" && offers.portal && (
        <section aria-label="Découvrir Trame Studio" className={cn(offerFrame, "@container me-1")}>
          <OfferCover tier="studio" />
          <div className="space-y-4 p-5 sm:p-6">
            <h3 className="comic-type section-title text-xl">
              {studioFactor ? `${studioFactor} fois le quota mensuel de Pro` : "Accès aux modèles avancés"}
            </h3>
            <PlanModels tier="studio" />
            <div className="flex flex-wrap items-center gap-3">
              <Button className={settingsAction} variant="brand" disabled={!!busy} onClick={() => void visit("portal")}>
                Passer à Trame Studio <ArrowUpRight aria-hidden="true" />
              </Button>
              <p className="text-xs text-muted-foreground">Choisissez et confirmez votre changement d’offre dans Polar.</p>
            </div>
          </div>
        </section>
      )}

      {(showPlans || sub) && <SubscriptionDetails />}

      <section className="space-y-1.5">
        <h2 className="comic-type section-title text-xl">{sub || pending || offers.manageOnly ? "Fournisseurs personnels" : "Trame Gratuit"}</h2>
        <p className="text-sm leading-5 text-muted-foreground">Utilisez vos propres comptes OpenRouter, Gemini ou OpenAI.</p>
        <Link to="/settings" search={{ section: "security" }} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          Gérer mes fournisseurs personnels <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </section>
    </div>
  );
}
