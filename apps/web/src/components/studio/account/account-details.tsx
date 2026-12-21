import { Link } from "@tanstack/react-router";
import { ArrowUpRight, X } from "lucide-react";
import { TopupLink } from "@/components/subscription/topup-link";
import { Usage } from "@/components/subscription/usage";
import { PopoverClose, PopoverTitle } from "@/components/ui/popover";
import { availableQuota, lowQuotaPercent } from "@/lib/comic/agent/limits";
import { useStudioAgent } from "../agent/studio-agent";
import { IconButton } from "../studio-controls";

const linkClass = "flex min-h-9 items-center justify-between gap-2 rounded-md px-2 font-medium text-muted-foreground hover:bg-muted hover:text-foreground";

export function AccountDetails() {
  const { connection, connections } = useStudioAgent();
  const billing = connection?.billing;
  const sub = billing?.subscription;

  return (
    <>
      <div className="sticky top-0 z-10 flex items-center justify-between bg-popover py-2 pr-2 pl-3.5">
        <PopoverTitle className="text-[15px] font-semibold tracking-tight">
          {sub ? "Quota mensuel Trame" : "Mon compte IA"}
        </PopoverTitle>
        <PopoverClose render={<IconButton label="Fermer le compte" />}><X /></PopoverClose>
      </div>
      {sub && (
        <div className="px-3.5 pb-2">
          <Usage compact subscription={sub} />
          {!!sub.packs?.length && <div className="mt-3"><TopupLink featured={availableQuota(sub) <= lowQuotaPercent} /></div>}
        </div>
      )}
      {!Object.values(connections).some(Boolean) && (
        <p className="px-3.5 pb-3 text-muted-foreground">Aucun fournisseur IA connecté.</p>
      )}
      <div className="grid border-t p-1.5">
        <Link to="/settings" search={{ section: "security" }} className={linkClass}>
          Connexions IA <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </Link>
        {billing?.enabled && (
          <Link to="/settings" search={{ section: "subscription" }} className={linkClass}>
            {sub ? "Mon abonnement" : "Découvrir Trame Pro"} <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        )}
      </div>
    </>
  );
}
