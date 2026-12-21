import { Link } from "@tanstack/react-router";
import { ArrowUpRight, X } from "lucide-react";
import { providerNames } from "@my-better-t-app/backend/agent/models";
import { directProviders } from "@/components/agent-access/provider-panel";
import { TopupLink } from "@/components/subscription/topup-link";
import { Usage } from "@/components/subscription/usage";
import { PopoverClose, PopoverTitle } from "@/components/ui/popover";
import { availableQuota, lowQuotaPercent } from "@/lib/comic/agent/limits";
import { useStudioAgent } from "../agent/studio-agent";
import { IconButton } from "../studio-controls";
import { BalanceDetails, type OpenRouterBalance } from "./openrouter-balance";

const linkClass = "flex min-h-9 items-center justify-between gap-2 rounded-md px-2 font-medium text-muted-foreground hover:bg-muted hover:text-foreground";
const billingLinks = {
  gemini: "https://aistudio.google.com/billing",
  openai: "https://platform.openai.com/settings/organization/billing/overview",
};

export function AccountDetails({ balance, trameFirst }: { balance: OpenRouterBalance; trameFirst: boolean }) {
  const { connection, connections } = useStudioAgent();
  const billing = connection?.billing;
  const sub = billing?.subscription;
  const direct = directProviders.filter((provider) => connections[provider]);
  const personal = connections.openrouter || direct.length > 0;
  const quota = sub && (
    <div className="px-3.5 pb-2">
      {personal && <h3 className="mb-1 font-semibold">Quota mensuel Trame</h3>}
      <Usage compact subscription={sub} />
      {!!sub.packs?.length && <div className="mt-3"><TopupLink featured={availableQuota(sub) <= lowQuotaPercent} /></div>}
    </div>
  );

  return (
    <>
      <div className="sticky top-0 z-10 flex items-center justify-between bg-popover py-2 pr-2 pl-3.5">
        <PopoverTitle className="text-[15px] font-semibold tracking-tight">
          {sub && !personal ? "Quota mensuel Trame" : "Mon compte IA"}
        </PopoverTitle>
        <PopoverClose render={<IconButton label="Fermer le compte" />}><X /></PopoverClose>
      </div>
      <div className="grid divide-y [&>*+*]:pt-3">
        {trameFirst && quota}
        {connections.openrouter && <BalanceDetails {...balance} />}
        {!trameFirst && quota}
      </div>
      {direct.length > 0 && (
        <div className="grid p-1.5">
          {direct.map((provider) => (
            <a key={provider} href={billingLinks[provider]} target="_blank" rel="noreferrer" className={linkClass}>
              Facturation {providerNames[provider]} <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </a>
          ))}
        </div>
      )}
      {!sub && !personal && (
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
