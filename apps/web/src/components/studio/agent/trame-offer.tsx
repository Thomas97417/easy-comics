import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { offerAction, OfferBenefits, OfferCover, offerFrame } from "@/components/subscription/offer";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function TrameOfferLink() {
  return (
    <Link
      to="/settings"
      search={{ section: "subscription" }}
      className={cn(offerFrame, "group mb-1.5 block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring")}
    >
      <OfferCover />
      <span className="comic-type flex min-h-10 items-center justify-between gap-2 bg-brand px-3 py-2 text-base text-brand-foreground transition-colors group-hover:bg-[#ff603c]">
        Découvrir Pro et Studio
        <ArrowRight aria-hidden="true" className="size-4.5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

export function TrameOffer() {
  return (
    <section className={cn(offerFrame, "me-1")}>
      <OfferCover />
      <div className="p-4">
        <OfferBenefits />
        <Link
          to="/settings"
          search={{ section: "subscription" }}
          className={cn(buttonVariants({ variant: "brand", size: "lg" }), offerAction, "mt-4")}
        >
          Voir les abonnements
          <ArrowRight aria-hidden="true" className="size-4.5 motion-safe:transition-transform motion-safe:group-hover/button:translate-x-0.5" />
        </Link>
      </div>
    </section>
  );
}
