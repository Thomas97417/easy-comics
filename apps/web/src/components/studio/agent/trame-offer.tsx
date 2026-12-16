import { Link } from "@tanstack/react-router";
import { ArrowRight, ImageIcon, MessageSquareText, RefreshCw } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function TrameOffer() {
  return (
    <section className="me-1 overflow-hidden rounded-sm border border-foreground bg-card shadow-[3px_3px_0_var(--foreground)]">
      <div className="relative isolate flex min-h-28 flex-col items-start justify-center border-b border-foreground px-4 py-3">
        <div
          aria-hidden="true"
          className="absolute inset-y-0 right-0 -z-10 w-[62%] max-w-[calc(100%-7.5rem)] bg-[url(/comic/plume.webp)] bg-cover bg-position-[60%_center] mask-l-from-65% mask-l-to-100% dark:bg-[url(/comic/plume-nuit.webp)] dark:bg-card dark:bg-blend-lighten"
        />
        <h2 className="flex flex-col gap-1.5">
          <span className="text-[10px] font-bold tracking-[0.14em] uppercase">Abonnement</span>
          <span className="comic-type flex items-center gap-1.5 text-[2rem]">
            <img src="/trame.svg" alt="" width={44} height={36} className="w-8" />
            <span className="brand-name">Trame</span>
          </span>
        </h2>
        <p className="mt-2 text-xs font-semibold text-primary">Sans clé API</p>
      </div>
      <div className="p-4">
        <ul className="grid gap-2 text-xs leading-4.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-primary">
          <li className="flex items-center gap-2.5"><MessageSquareText aria-hidden="true" />Aide au scénario et aux dialogues</li>
          <li className="flex items-center gap-2.5"><ImageIcon aria-hidden="true" />Génération d’illustrations</li>
          <li className="flex items-center gap-2.5"><RefreshCw aria-hidden="true" />Limites renouvelées chaque semaine</li>
        </ul>
        <Link
          to="/settings"
          search={{ section: "subscription" }}
          className={cn(
            buttonVariants({ variant: "brand", size: "lg" }),
            "comic-type mt-4 h-11 w-full justify-between rounded-[2px] px-3 text-base",
          )}
        >
          Voir les abonnements
          <ArrowRight aria-hidden="true" className="size-4.5 motion-safe:transition-transform motion-safe:group-hover/button:translate-x-0.5" />
        </Link>
      </div>
    </section>
  );
}
