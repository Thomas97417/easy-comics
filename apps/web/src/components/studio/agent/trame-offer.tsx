import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { offerAction, OfferBenefits, OfferCover, offerFrame } from "@/components/subscription/offer";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function TrameOffer() {
  return (
    <section className={cn(offerFrame, "me-1")}>
      <OfferCover />
      <div className="p-4">
        <OfferBenefits compact />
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
