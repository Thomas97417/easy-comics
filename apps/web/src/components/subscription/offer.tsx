import { ImageIcon, MessageSquareText, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { planNames } from "./access";

export const offerFrame = "overflow-hidden rounded-sm border border-foreground bg-card shadow-[3px_3px_0_var(--foreground)]";
export const offerAction = "comic-type h-11 w-full justify-between rounded-[2px] px-3 text-base";

export function OfferCover({ tier }: { tier?: keyof typeof planNames }) {
  const studio = tier === "studio";
  return (
    <header
      className={cn(
        "relative isolate flex flex-col items-start justify-center border-b border-foreground",
        tier ? "min-h-[clamp(8rem,36cqw,10rem)] px-5 py-4" : "min-h-28 px-4 py-3",
        studio && "bg-brand-foreground text-white",
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-y-0 right-0 -z-10 bg-cover mask-l-from-65% mask-l-to-100%",
          tier ? "w-[66%] max-w-[min(23rem,100%-7.25rem)]" : "w-[62%] max-w-[calc(100%-7.5rem)]",
          studio
            ? "bg-[url(/comic/toits-nuit.webp)] bg-position-[70%_30%]"
            : "bg-[url(/comic/plume.webp)] bg-position-[60%_center] dark:bg-[url(/comic/plume-nuit.webp)] dark:bg-card dark:bg-blend-lighten",
          tier && !studio && "bg-position-[60%_35%]",
        )}
      />
      <h2 className="flex flex-col items-start gap-1.5" aria-label={tier && planNames[tier]}>
        {!tier && <span className="text-[10px] font-bold tracking-[0.14em] uppercase">Abonnement</span>}
        <span className={cn("comic-type flex items-center gap-[0.18em]", tier ? "text-2xl" : "text-[2rem]")}>
          <img src="/trame.svg" alt="" width={44} height={36} className="w-[1em]" />
          <span className="brand-name">Trame</span>
        </span>
        {tier && <span className="comic-type text-[clamp(2.625rem,13cqw,3.75rem)]">{tier}</span>}
      </h2>
      {!tier && <p className="mt-2 text-xs font-semibold text-primary">Sans clé API</p>}
    </header>
  );
}

export function OfferBenefits({ compact = false }: { compact?: boolean }) {
  return (
    <ul className={cn(
      "grid [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-primary",
      compact ? "gap-2 text-xs leading-4.5" : "gap-3 text-sm leading-5",
    )}>
      <li className="flex items-center gap-2.5"><MessageSquareText aria-hidden="true" />Aide au scénario et aux dialogues</li>
      <li className="flex items-center gap-2.5"><ImageIcon aria-hidden="true" />Génération d’illustrations</li>
      <li className="flex items-center gap-2.5"><RefreshCw aria-hidden="true" />Limites renouvelées chaque semaine</li>
    </ul>
  );
}
