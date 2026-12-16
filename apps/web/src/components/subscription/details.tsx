import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { PlanModels } from "./plan-models";
import type { planNames } from "./access";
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

export function SubscriptionDetails({ tier }: { tier?: keyof typeof planNames }) {
  return (
    <div className="divide-y border-y">
      {tier && (
        <Detail title="Quels modèles sont inclus dans mon abonnement ?">
          <div className="@container grid gap-5 text-foreground">
            <PlanModels tier="pro" />
            {tier === "studio" && <PlanModels tier="studio" />}
          </div>
        </Detail>
      )}
      <Detail title="Puis-je utiliser mon compte OpenRouter ?">
        Tous les modèles intégrés à Trame, y compris les modèles avancés, sont accessibles sans abonnement
        avec votre compte OpenRouter. Sélectionnez le modèle dans la rubrique OpenRouter de l’agent.
        OpenRouter vous facture directement, sans utiliser vos limites Trame.
      </Detail>
      <Detail title="Comment fonctionnent les limites ?">
        <p>
          L’assistant et les illustrations ont chacun leur limite. Studio multiplie les deux limites de Pro par quatre.
          Elles se renouvellent tous les sept jours à partir de la souscription, sans cumul.
        </p>
        <p className="mt-2">
          La consommation dépend du modèle et de la demande. Les modèles avancés peuvent utiliser plus de capacité par appel. Une limite atteinte bloque uniquement les appels concernés.
          Aucun dépassement n’est facturé.
        </p>
      </Detail>
    </div>
  );
}
