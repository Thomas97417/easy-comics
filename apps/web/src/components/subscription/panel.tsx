import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAction, useQuery } from "convex/react";
import { ArrowUpRight, Check, LoaderCircle } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { trameChat, trameImages } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/cloud";
import { formatComicDate } from "@/lib/comic/format";
import { settingsAction, SettingsPanel } from "../settings/settings-card";
import { planNames, useAgentAccess } from "./access";
import { Usage } from "./usage";

type Destination = keyof typeof planNames | "portal";

function monthlyPrice(amount: number, currency: string) {
  const format = new Intl.NumberFormat("fr-FR", { style: "currency", currency });
  return format.format(amount / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2));
}

export function SubscriptionPanel({ ownerId, checkout }: { ownerId: string; checkout?: boolean }) {
  const connection = useAgentAccess(ownerId);
  const offers = useQuery(api.billing.polar.offers);
  const redirect = useAction(api.billing.polar.redirect);
  const [busy, setBusy] = useState<Destination>();
  if (!connection || !offers) return <Skeleton className="h-52 rounded-lg" aria-label="Chargement des offres" />;
  const { billing } = connection;
  const sub = billing?.subscription;
  const pending = checkout && !sub && !offers.manageOnly;
  const available = billing?.enabled && offers.plans.length > 0;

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

  return (
    <div className="space-y-5">
      <SettingsPanel className="settings-framed-card overflow-hidden rounded-sm">
        <div className="print-panel flex flex-wrap items-center justify-between gap-3 bg-muted/40 p-4 sm:p-5">
          <div>
            <h2 className="comic-type print-title text-2xl">
              {sub ? planNames[sub.tier] : offers.manageOnly || pending ? "Abonnement Trame" : "Trame Gratuit"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {sub ? (sub.canceling ? "Accès jusqu’au " : "Prochaine échéance le ") + formatComicDate(sub.expiresAt)
                : "Utilisez vos propres comptes OpenRouter, Gemini ou OpenAI."}
            </p>
          </div>
          {offers.portal && (
            <Button className={settingsAction} variant="outline" disabled={!!busy} onClick={() => void visit("portal")}>
              {busy === "portal" ? <LoaderCircle className="animate-spin" /> : <ArrowUpRight />}
              {sub ? "Gérer mon abonnement" : "Ouvrir le portail Polar"}
            </Button>
          )}
        </div>
        {sub && (
          <section aria-label="Limites hebdomadaires" className="space-y-4 border-t p-4 sm:p-5">
            <h3 className="font-semibold">Capacité restante cette semaine</h3>
            <Usage subscription={sub} />
            <p className="text-sm leading-5 text-muted-foreground">
              {sub.tier === "pro" ? "Pour quadrupler les deux limites, passez à Studio depuis le portail Polar. " : ""}
              Vous pouvez y changer d’offre, consulter vos factures ou résilier.
            </p>
          </section>
        )}
      </SettingsPanel>

      {offers.manageOnly && !sub ? (
        <p role="status" className="rounded-md border bg-muted/40 p-4 text-sm">
          L’accès aux modèles Trame est suspendu. Vérifiez l’état de votre abonnement dans le portail Polar.
        </p>
      ) : pending ? (
        <p role="status" className="rounded-md border bg-muted/40 p-4 text-sm">
          En attente de la confirmation de Polar. Votre abonnement s’affichera ici dès sa validation.
          Si l’attente se prolonge, vérifiez votre achat dans le portail Polar avant de réessayer.{" "}
          <Link to="/settings" search={{ section: "subscription" }} replace className="font-medium text-primary underline">
            Revenir aux offres
          </Link>
        </p>
      ) : !sub && available ? (
        <section aria-label="Offres mensuelles" className="grid gap-4 pe-0.5 sm:grid-cols-2">
          {offers.plans.map(({ tier, amount, currency }) => (
            <SettingsPanel key={tier} className="settings-framed-card flex flex-col gap-4 rounded-sm p-5">
              <h3 className="comic-type print-title text-2xl">{planNames[tier]}</h3>
              <p className="text-sm text-muted-foreground">
                <strong className="text-2xl text-foreground tabular-nums">
                  {monthlyPrice(amount, currency)}
                </strong> / mois
              </p>
              <ul className="grow space-y-2 text-sm">
                <li className="flex items-center gap-2"><Check className="size-4 shrink-0 text-primary" />Assistant et illustrations</li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 shrink-0 text-primary" />
                  {tier === "pro" ? "Deux limites hebdomadaires" : "4 fois les capacités de Pro"}
                </li>
              </ul>
              <Button className={settingsAction} variant={tier === "pro" ? "brand" : "secondary"}
                disabled={!!busy} onClick={() => void visit(tier)}>
                {busy === tier && <LoaderCircle className="animate-spin" />}
                Choisir {planNames[tier]} <ArrowUpRight aria-hidden="true" />
              </Button>
            </SettingsPanel>
          ))}
        </section>
      ) : !sub && <p className="text-sm text-muted-foreground">Les abonnements sont momentanément indisponibles.</p>}

      <div className="space-y-2 text-sm leading-6 text-muted-foreground">
        {(available || sub) && <p>
          <strong className="text-foreground">Assistant</strong> · {Object.values(trameChat).map((m) => m.label).join(" et ")}
          <br />
          <strong className="text-foreground">Images</strong> · {Object.values(trameImages).map((m) => m.label).join(" et ")}
        </p>}
        {(available || sub) && <p>
          Les limites se renouvellent tous les sept jours à partir de la souscription, sans cumul.
          La consommation dépend du modèle et de la demande. Une limite atteinte bloque uniquement les appels concernés.
          Aucun dépassement n’est facturé.
        </p>}
        {available && !sub && <p>
          Paiement et renouvellement mensuel automatique via Polar. Le montant final, taxes comprises, est indiqué
          avant paiement. Résiliation possible depuis le portail Polar.
        </p>}
        <Link to="/settings" search={{ section: "security" }} className="font-medium text-primary underline">
          Gérer mes fournisseurs personnels
        </Link>
      </div>
    </div>
  );
}
