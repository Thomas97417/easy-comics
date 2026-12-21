import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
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
      <Detail title="Puis-je utiliser mon compte OpenRouter ?">
        Tous les modèles intégrés à Trame, y compris les modèles avancés, sont accessibles sans abonnement
        avec votre compte OpenRouter. Sélectionnez le modèle dans la rubrique OpenRouter de l’agent.
        OpenRouter vous facture directement, sans utiliser votre quota Trame.
      </Detail>
      <Detail title="Comment fonctionne le quota Trame ?">
        <p>
          L’assistant et les illustrations partagent un quota mensuel pour tous vos projets.
          À chaque renouvellement de l’abonnement, le quota revient à 100 % sans report du solde précédent.
          Si vous changez d’offre en cours de période, la consommation déjà enregistrée est déduite du nouveau quota.
        </p>
        <p className="mt-2">
          La consommation dépend du modèle et de la demande. Les modèles avancés peuvent utiliser plus de capacité par appel. Si le solde est insuffisant, vous pouvez choisir un modèle plus économique, utiliser un fournisseur personnel ou attendre le renouvellement.
          Aucun dépassement n’est facturé.
        </p>
      </Detail>
      <Detail title="Comment fonctionnent les recharges ?">
        Les abonnés Pro et Studio peuvent acheter plusieurs recharges ponctuelles. Chaque recharge est valable
        90 jours à compter du paiement. Sa capacité reste la même si vous changez d’offre et les modèles
        disponibles restent ceux de votre abonnement. En cas d’interruption de l’abonnement, le solde
        redevient utilisable à la réactivation, dans la limite des 90 jours.
        Le quota mensuel est utilisé en premier, sauf si une recharge expire avant le renouvellement.
      </Detail>
    </div>
  );
}
