import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { trameChat, trameImages } from "@my-better-t-app/backend/agent/models";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

function Detail({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Collapsible>
      <CollapsibleTrigger className="group flex w-full items-center justify-between gap-4 py-4 text-left text-sm font-semibold hover:text-primary">
        {title}
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-aria-expanded:rotate-180 motion-safe:transition-transform" />
      </CollapsibleTrigger>
      <CollapsibleContent className="pb-4 text-sm leading-6 text-pretty text-muted-foreground">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}

export function SubscriptionDetails() {
  return (
    <div className="divide-y border-y">
      <Detail title="Quels modèles sont inclus ?">
        <p><strong className="text-foreground">Assistant</strong> · {Object.values(trameChat).map((m) => m.label).join(" et ")}</p>
        <p><strong className="text-foreground">Images</strong> · {Object.values(trameImages).map((m) => m.label).join(" et ")}</p>
      </Detail>
      <Detail title="Comment fonctionnent les limites ?">
        <p>
          L’assistant et les illustrations ont chacun leur limite. Studio multiplie les deux limites de Pro par quatre.
          Elles se renouvellent tous les sept jours à partir de la souscription, sans cumul.
        </p>
        <p className="mt-2">
          La consommation dépend du modèle et de la demande. Une limite atteinte bloque uniquement les appels concernés.
          Aucun dépassement n’est facturé.
        </p>
      </Detail>
    </div>
  );
}
