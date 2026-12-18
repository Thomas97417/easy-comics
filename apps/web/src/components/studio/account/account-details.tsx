import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { ArrowLeft, ArrowUpRight, X } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Usage } from "@/components/subscription/usage";
import type { Bucket } from "@/components/subscription/usage-ring";
import { PopoverClose, PopoverTitle } from "@/components/ui/popover";
import { exhaustedQuotas } from "@/lib/comic/agent/limits";
import { useDraftSettings, useStudioAgent } from "../agent/studio-agent";
import { IconButton } from "../studio-controls";
import { AccountModels } from "./account-models";
import type { AccountProps } from "./studio-account";

export function AccountDetails({ draftKey, agent, onHighlight }: AccountProps & {
  onHighlight: (bucket?: Bucket) => void;
}) {
  const { connection, connections, pending } = useStudioAgent();
  const { current, selected, draftId, conversations } = agent;
  const composing = draftId !== undefined && draftId === selected;
  const { draftSettings, onDraftSettings } = useDraftSettings(composing ? draftId : undefined);
  const billing = connection?.billing;
  const sub = billing?.subscription;
  const exhausted = sub && exhaustedQuotas(sub);
  const connected = Object.values(connections).some(Boolean);
  const thread = useQuery(api.agent.studio.get, connected && (current || composing)
    ? { draftKey, conversationKey: selected } : "skip");
  const [bucket, setBucket] = useState<Bucket>();
  const close = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const rows = useRef<Record<Bucket, HTMLButtonElement | null>>({ chat: null, images: null });
  const choosing = thread && !thread.archived ? bucket : undefined;
  const title = choosing ? (choosing === "chat" ? "Modèle de conversation" : "Modèle d’illustration")
    : sub ? "Limites Trame" : "Mon compte IA";

  function navigate(next?: Bucket) {
    // Keep focus inside the popover as the selected button unmounts.
    close.current?.focus({ preventScroll: true });
    setBucket(next);
    onHighlight(undefined);
    requestAnimationFrame(() => {
      const target = next ? back.current : bucket && rows.current[bucket];
      target?.focus({ preventScroll: true });
    });
  }

  return (
    <div onKeyDown={(event) => {
      if (choosing && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        navigate();
      }
    }}>
      <div className="sticky top-0 z-10 flex items-center gap-1.5 bg-popover px-3 pt-2.5 pb-1">
        {choosing && <IconButton ref={back} label="Retour au compte" onClick={() => navigate()}><ArrowLeft /></IconButton>}
        <PopoverTitle className="flex-1 px-1 text-[15px] font-semibold tracking-tight">{title}</PopoverTitle>
        <PopoverClose ref={close} render={<IconButton label="Fermer le compte" />}><X /></PopoverClose>
      </div>
      {!choosing && sub && (
        <div className="space-y-2 border-b px-4 pt-2 pb-3.5">
          <Usage compact subscription={sub} onHighlight={onHighlight} />
          {(exhausted?.chat || exhausted?.images) && (
            <p role="status" className="text-[11.5px] text-primary">
              {exhausted.chat && exhausted.images ? "Limites Trame atteintes." :
                exhausted.chat ? "Limite Assistant atteinte." : "Limite Images atteinte."} Aucun changement automatique de fournisseur.
            </p>
          )}
        </div>
      )}
      {!connected ? <p className="px-4 py-3 text-muted-foreground">Aucun fournisseur IA connecté.</p>
        : conversations && !current && !composing ? <p className="px-4 py-3 text-muted-foreground">Aucune conversation active.</p>
        : !thread || thread.archived ? <p role="status" className="px-4 py-3 text-muted-foreground">Chargement des réglages…</p>
        : (
          <AccountModels
            draftKey={draftKey}
            conversationKey={selected}
            settings={draftSettings ?? thread.settings}
            onDraftSettings={onDraftSettings}
            disabled={pending || !!current?.working}
            bucket={choosing}
            navigate={navigate}
            rows={rows}
          />
        )}
      {!choosing && (
        <div className="flex flex-wrap justify-between gap-2 border-t px-4 py-3 text-[11.5px] font-medium text-muted-foreground">
          <Link to="/settings" search={{ section: "security" }} className="inline-flex items-center gap-1 hover:text-primary">
            Connexions IA <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
          {billing?.enabled && (
            <Link to="/settings" search={{ section: "subscription" }} className="inline-flex items-center gap-1 hover:text-primary">
              {sub ? "Mon abonnement" : "Découvrir Trame Pro"} <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
