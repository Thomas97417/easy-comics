import { useMutation, useQuery } from "convex/react";
import { ArrowUpRight } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { toast } from "sonner";
import { ProviderKeyPanels } from "@/components/agent-access/provider-key-panels";
import { OpenRouterConnect } from "@/components/openrouter-connect";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { settingsAction } from "./settings-card";

function OpenRouterAccess({ connected, keyHash }: { connected: boolean; keyHash?: string }) {
  const disconnect = useMutation(api.agent.keys.disconnect);

  return (
    <div className="agent-provider-frame" data-provider="openrouter">
      <div className="agent-provider-print print-panel flex flex-wrap items-center justify-between gap-3 p-3 sm:px-4">
        <div className="min-w-0">
          <h3 className="comic-type print-title text-base">OpenRouter</h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {connected ? "Compte connecté" : "Associez votre compte pour utiliser vos crédits OpenRouter."}
          </p>
        </div>
        {connected ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <a
              className="inline-flex min-h-8 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
              target="_blank"
              rel="noreferrer"
              href={keyHash ? `https://openrouter.ai/keys/${keyHash}` : "https://openrouter.ai/keys"}
            >
              Gérer ou révoquer la clé
              <ArrowUpRight aria-hidden="true" className="size-3" />
            </a>
            <Button
              type="button"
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
          </div>
        ) : (
          <OpenRouterConnect variant="brand" className={settingsAction} />
        )}
      </div>
    </div>
  );
}

export function AgentAccess() {
  const connection = useQuery(api.agent.keys.connection);

  return (
    <section aria-labelledby="security-ai-title" className="space-y-3">
      <h2 id="security-ai-title" className="section-title comic-type text-2xl">Connexions IA</h2>
      {connection ? (
        <div className="grid gap-3 pe-0.5">
          <ProviderKeyPanels
            connections={{ gemini: !!connection.gemini, openai: !!connection.openai }}
            keyPreviews={connection.keyPreviews}
            multiple
            showSavedKeyInInput
            className="gap-3 sm:grid-cols-2"
          />
          <OpenRouterAccess connected={connection.connected} keyHash={connection.keyHash} />
        </div>
      ) : (
        <div role="status" className="grid gap-3 sm:grid-cols-2">
          <span className="sr-only">Chargement des connexions IA…</span>
          <Skeleton className="h-16 rounded-sm" />
          <Skeleton className="h-16 rounded-sm" />
          <Skeleton className="h-16 rounded-sm sm:col-span-2" />
        </div>
      )}
      <p className="text-sm leading-5 text-pretty text-muted-foreground">
        Gemini et OpenAI facturent les appels sur le compte associé à votre clé API.
      </p>
    </section>
  );
}
