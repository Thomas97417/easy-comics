import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAction, useQuery } from "convex/react";
import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/cloud";
import { formatPrice } from "@/lib/format-price";
import { cn } from "@/lib/utils";
import { type Subscription, planNames } from "./access";
import { offerFrame } from "./offer";
import { TopupHistory } from "./topup-history";
import { percent } from "./usage";

type Size = Subscription["packs"][number]["size"];
const names = { small: "Recharge S", medium: "Recharge M", large: "Recharge L" };

export function TopupReceipt({ checkoutId }: { checkoutId: string }) {
  const receipt = useQuery(api.billing.orders.receipt, { checkoutId });
  return (
    <div role="status" className="space-y-2 rounded-md border bg-muted/40 p-4 text-sm">
      <p>{receipt === null ? "Aucune recharge associée à ce paiement sur ce compte." :
        receipt?.refunded ? "Un remboursement a été enregistré pour cette recharge. Consultez votre historique." :
        receipt?.paid ? `${names[receipt.size]} confirmée par Polar. Vous pouvez revenir à l’atelier.` :
        "Confirmation de la recharge en attente. Vérifiez votre achat dans Polar avant de réessayer."}</p>
      <Link to="/settings" search={{ section: "subscription" }} replace className="font-medium text-primary underline">
        Fermer
      </Link>
    </div>
  );
}

export function Topups({ subscription }: { subscription?: Subscription | null }) {
  const section = useRef<HTMLElement>(null);
  const checkout = useAction(api.billing.orders.checkout);
  const [busy, setBusy] = useState<Size>();
  const packs = subscription?.packs;
  useEffect(() => {
    if (window.location.hash === "#recharges") section.current?.scrollIntoView?.();
  }, [packs?.length]);

  async function buy(size: Size) {
    if (busy) return;
    setBusy(size);
    try {
      window.location.assign(await checkout({ size }));
    } catch (error) {
      setBusy(undefined);
      toast.error(comicActionMessage(error, "Impossible d’ouvrir Polar pour le moment."));
    }
  }

  return (
    <section id="recharges" ref={section} aria-label="Recharges ponctuelles" className="@container scroll-mt-6 space-y-4 text-sm">
      {subscription && !!packs?.length && (
        <>
          <h2 className="comic-type section-title text-2xl">Recharges ponctuelles</h2>
          <p className="leading-5 text-muted-foreground">
            Ajoutez de la capacité pour l’assistant et les images pendant <strong className="text-foreground">90 jours</strong>.
            Chaque recharge reste valable après le renouvellement et nécessite un abonnement actif.
          </p>
          <div className="grid gap-x-4 gap-y-7 pe-1 pt-3 @min-[34rem]:grid-cols-3">
            {packs.map(({ size, amount, currency, percent: value }) => (
              <article key={size} className={cn(offerFrame, "relative flex flex-col gap-3 px-4 pt-6 pb-4",
                size === "medium" && "overflow-visible bg-accent/50")}>
                {size === "medium" && (
                  <span id="recharge-m-recommendation"
                    className="comic-type absolute inset-x-0 top-0 mx-auto w-fit -translate-y-1/2 -rotate-3 border border-brand-foreground bg-brand px-2.5 py-1 text-sm leading-none text-brand-foreground shadow-[2px_2px_0_var(--foreground)]">
                    Recommandée
                  </span>
                )}
                <h3 className="comic-type text-lg">{names[size]}</h3>
                <div className="grow">
                  <strong className="block text-2xl tracking-tight text-teal-700 tabular-nums dark:text-teal-400">+{percent(value)}</strong>
                  <span className="text-xs text-muted-foreground">du quota mensuel {planNames[subscription.tier]}</span>
                </div>
                <Button variant={size === "medium" ? "brand" : "outline"} className="rounded-md font-semibold" disabled={!!busy}
                  aria-describedby={size === "medium" ? "recharge-m-recommendation" : undefined}
                  aria-label={`Acheter la ${names[size]} pour ${formatPrice(amount, currency)}`} onClick={() => void buy(size)}>
                  {formatPrice(amount, currency)}
                  {busy === size ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <ArrowUpRight aria-hidden="true" />}
                </Button>
              </article>
            ))}
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            Paiement unique, sans recharge automatique. Polar affiche le total TTC avant paiement.
            Trame utilise d’abord le solde qui expire le plus tôt.
          </p>
        </>
      )}
      {!subscription && (
        <p className="text-muted-foreground">
          Pour utiliser le solde d’une recharge, réactivez votre abonnement avant l’expiration de la recharge.
        </p>
      )}
      <TopupHistory names={names} />
    </section>
  );
}
