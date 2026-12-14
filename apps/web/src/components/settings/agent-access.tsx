import { useMutation, useQuery } from "convex/react";
import { providerNames } from "@my-better-t-app/backend/agent/models";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { OpenRouterConnect } from "@/components/openrouter-connect";
import { ProviderKeyForm } from "@/components/provider-key-form";
import { SettingsPanel, SettingsRow, settingsAction } from "./settings-card";

export function AgentAccess() {
  const connection = useQuery(api.agent.keys.connection);
  const disconnect = useMutation(api.agent.keys.disconnect);
  return (
    <SettingsPanel className="divide-y">
      <SettingsRow
        title="Agent IA · OpenRouter"
        description="Associez votre compte pour utiliser vos crédits OpenRouter avec les modèles correspondants."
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
              href={connection.keyHash ? `https://openrouter.ai/keys/${connection.keyHash}` : "https://openrouter.ai/keys"}
            >
              Gérer ou révoquer la clé
            </a>
          </div>
        ) : (
          <OpenRouterConnect className={settingsAction} />
        )}
      </SettingsRow>
      {connection && (["gemini", "openai"] as const).map((provider) => (
        <SettingsRow
          key={provider}
          title={providerNames[provider]}
          description="Les appels directs sont facturés sur le compte API associé à votre clé."
        >
          <ProviderKeyForm
            provider={provider}
            connected={!!connection[provider]}
            savedPreview={connection.keyPreviews?.[provider]}
            actionClassName={settingsAction}
          />
        </SettingsRow>
      ))}
    </SettingsPanel>
  );
}
