import type { ReactNode } from "react";
import type { FunctionReturnType } from "convex/server";
import { ArrowRight, LoaderCircle, LockKeyhole } from "lucide-react";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { planNames } from "./access";
import { offerAction, OfferCover, offerFrame } from "./offer";
import { PlanModels } from "./plan-models";

type MonthlyPlans = FunctionReturnType<typeof api.billing.polar.offers>["plans"];
export type Destination = keyof typeof planNames | "portal";

function monthlyPrice(amount: number, currency: string) {
  const format = new Intl.NumberFormat("fr-FR", { style: "currency", currency });
  return format.format(amount / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2));
}

export function Plans({ plans, studioFactor, busy, visit, portal }: {
  plans: MonthlyPlans;
  studioFactor?: string;
  busy?: Destination;
  visit: (destination: Destination) => void;
  portal: ReactNode;
}) {
  return (
    <section aria-label="Offres mensuelles" className="@container space-y-5">
      <div className={cn("grid gap-6 pe-1", plans.length > 1 && "@min-[39rem]:grid-cols-2")}>
        {plans.map(({ tier, amount, currency }) => (
          <article key={tier} className={cn(offerFrame, "@container flex min-w-0 flex-col")}>
            <OfferCover tier={tier} />
            <div className="flex grow flex-col gap-5 p-5 @min-[24rem]:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-baseline gap-1.5 text-sm text-muted-foreground">
                  <strong className="text-[clamp(1.5rem,9cqw,1.875rem)] leading-9 tracking-tight text-foreground tabular-nums">
                    {monthlyPrice(amount, currency)}
                  </strong>
                  / mois
                </p>
                {tier === "studio" && studioFactor && (
                  <span className="inline-flex -rotate-3 items-center gap-1 border border-brand-foreground bg-brand px-2 py-1 text-brand-foreground shadow-[2px_2px_0_var(--foreground)]">
                    <span className="comic-type text-base">Quota</span>
                    <strong className="text-base leading-none font-extrabold">×{studioFactor}</strong>
                    <span className="sr-only">par rapport à Pro</span>
                  </span>
                )}
              </div>
              <PlanModels tier={tier} />
              <Button
                className={cn(offerAction, "mt-auto")}
                variant="brand"
                disabled={!!busy}
                aria-busy={busy === tier}
                onClick={() => visit(tier)}
              >
                Choisir {planNames[tier]}
                {busy === tier ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : (
                  <ArrowRight aria-hidden="true" className="size-4.5 motion-safe:transition-transform motion-safe:group-hover/button:translate-x-0.5" />
                )}
              </Button>
            </div>
          </article>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex flex-1 basis-80 items-start gap-2 text-xs leading-5 text-pretty text-muted-foreground">
          <LockKeyhole aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          Le quota revient à 100 % à chaque renouvellement mensuel de l’abonnement. Polar affiche le total TTC avant paiement.
          Vous pouvez résilier depuis le portail Polar.
        </p>
        {portal}
      </div>
    </section>
  );
}
