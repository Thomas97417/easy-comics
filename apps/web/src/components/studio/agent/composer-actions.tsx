import { ArrowUp, ChevronDown, Info, LoaderCircle, Square } from "lucide-react";
import { providerNames, type AgentProvider } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "./action-tooltip";

export function SendButton({ stop, busy, disabled }: { stop?: () => void; busy?: boolean; disabled?: boolean }) {
  return (
    <ActionTooltip
      description={stop ? "Arrêter après cet appel" : (
        <span className="grid gap-0.5">
          <span>Entrée pour envoyer</span>
          <span>Maj + Entrée pour aller à la ligne</span>
        </span>
      )}
      disabled={disabled}
    >
      <Button
        type={stop ? "button" : "submit"}
        onClick={(event) => {
          if (!stop) return;
          // A fast stop can turn this button back into a submitter before the click ends.
          event.preventDefault();
          stop();
        }}
        size="icon-sm"
        variant="secondary"
        className="ml-1 size-7 rounded-full bg-foreground text-background hover:bg-foreground/85 enabled:active:scale-95 disabled:bg-foreground/10 disabled:text-muted-foreground disabled:opacity-100"
        aria-label={stop ? "Arrêter après cet appel" : "Envoyer"}
        aria-busy={busy}
        disabled={disabled}
      >
        {stop ? (
          <Square aria-hidden="true" className="size-3 fill-current stroke-none" />
        ) : busy ? (
          <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
        ) : (
          <ArrowUp aria-hidden="true" strokeWidth={1.75} />
        )}
      </Button>
    </ActionTooltip>
  );
}

export function ChatCosts({ provider: chatProvider, dictationProvider, includesMemory, director }: {
  director?: boolean;
  provider: AgentProvider; dictationProvider?: AgentProvider; includesMemory: boolean;
}) {
  return (
    <details className="group mt-2 text-[11px] leading-4 text-muted-foreground">
      <summary className="flex cursor-pointer items-center gap-1.5 rounded-sm hover:text-foreground [&::-webkit-details-marker]:hidden">
        <Info aria-hidden="true" className="size-3.5 shrink-0" />
        <span>{chatProvider === "trame" ? "Assistant inclus avec Trame" : "Chat facturé via " + providerNames[chatProvider]}</span>
        <span>· Appels selon la demande</span>
        <ChevronDown aria-hidden="true" className="ml-auto size-3.5 shrink-0 group-open:rotate-180" />
      </summary>
      <p className="pt-1.5">
        L’agent choisit le nombre d’appels nécessaires à la préparation. Vous pouvez l’arrêter après l’appel en cours.
        Chaque étape validée est sauvegardée pour pouvoir reprendre la préparation.
        {director && " Le Directeur choisit le nombre d’appels supplémentaires pour analyser les illustrations et comparer les rendus, y compris les calques visibles existants. Vous pouvez suspendre et reprendre l’analyse."}
        {chatProvider === "trame"
          ? " Chaque appel utilise le quota Trame partagé avec les images."
          : " Chaque appel peut être facturé par votre fournisseur."}{" "}
        Le contexte du projet, les fiches et les pièces jointes accompagnent votre message.
        {includesMemory && " La mémoire peut augmenter le nombre de jetons par appel."}
      </p>
      <p className="pt-1.5">
        {dictationProvider
          ? providerNames[dictationProvider] + " peut facturer la dictée séparément."
          : "La dictée utilise le service vocal du navigateur, sans appel à votre compte IA."}
      </p>
    </details>
  );
}
