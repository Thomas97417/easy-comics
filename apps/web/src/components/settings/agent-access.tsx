import { useMutation, useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { OpenRouterConnect } from "@/components/openrouter-connect";
import { SettingsPanel, SettingsRow, settingsAction } from "./settings-card";

export function AgentAccess() {
  const connection = useQuery(api.agent.keys.connection);
  const disconnect = useMutation(api.agent.keys.disconnect);
  return (
    <SettingsPanel>
      <SettingsRow
        title="Agent IA · OpenRouter"
        description="Le chat et les illustrations utilisent vos crédits OpenRouter. Déconnecter ce service supprime la clé enregistrée dans Trame et interrompt les prochaines générations."
      >
        {!connection ? (
          <p role="status">Chargement…</p>
        ) : connection.connected ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              className={settingsAction}
              variant="outline"
              onClick={async () => {
                try {
                  await disconnect({});
                  toast.success("OpenRouter déconnecté.");
                } catch {
                  toast.error("Impossible de déconnecter OpenRouter.");
                }
              }}
            >
              Déconnecter OpenRouter
            </Button>
            <a
              className="text-sm font-bold underline"
              target="_blank"
              rel="noreferrer"
              href={`https://openrouter.ai/keys/${connection.keyHash}`}
            >
              Gérer ou révoquer la clé
            </a>
          </div>
        ) : (
          <OpenRouterConnect className={settingsAction} />
        )}
      </SettingsRow>
    </SettingsPanel>
  );
}
