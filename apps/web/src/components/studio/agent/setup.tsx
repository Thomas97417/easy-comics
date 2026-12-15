import { useId } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { providerNames, type AgentProvider } from "@my-better-t-app/backend/agent/models";
import { directProviders, ProviderPanelContent, providerPanelAction } from "@/components/agent-access/provider-panel";
import { OpenRouterConnect } from "@/components/openrouter-connect";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SubscriptionLink } from "./subscription-access";
import type { OpenConnections } from "./types";

export function AgentSetup({ mode, provider = "openrouter", canChooseModel = false, openConnections }: {
  mode: "sign-in" | "connect" | "reconnect";
  provider?: AgentProvider;
  canChooseModel?: boolean;
  openConnections?: OpenConnections;
}) {
  const returnTo = useLocation({ select: (location) => location.href });
  const keysTitle = useId();
  const signIn = mode === "sign-in";
  const reconnect = mode === "reconnect";
  const openrouter = provider === "openrouter" || provider === "trame";
  const providers = provider === "openrouter" || provider === "trame" ? directProviders : [provider];
  return (
    <section
      className={cn("min-h-0 overflow-y-auto px-4", reconnect ? "border-b bg-card py-3" : "flex-1 py-5")}
    >
      <h2 className={cn("comic-type section-title", reconnect ? "text-base" : "text-[1.35rem]")}>
        {signIn ? "Compte Trame" : provider === "trame" ? "Abonnement Trame inactif" : reconnect ? `${providerNames[provider]} à connecter` : "Connecter un fournisseur IA"}
      </h2>
      {signIn && (
        <p className="mt-2.5 text-[13px] leading-5 text-pretty text-muted-foreground">
          Connectez-vous à Trame pour utiliser l’agent dans l’atelier.
        </p>
      )}
      <div className={cn("grid gap-3 pe-0.5", reconnect ? "mt-2" : "mt-4")}>
        {!signIn && <SubscriptionLink />}
        {signIn ? (
          <Link
            to="/sign-in"
            search={{ retour: returnTo }}
            className={cn(
              buttonVariants({ variant: "brand", size: "lg" }),
              "w-full justify-between rounded-md px-3 font-semibold",
            )}
          >
            Se connecter à Trame
            <ArrowRight aria-hidden="true" />
          </Link>
        ) : openrouter ? (
          <OpenRouterConnect
            className={cn(
              "agent-provider-print print-panel comic-type w-full flex-row-reverse justify-between rounded-[2px] px-3 text-base",
              reconnect ? "h-9 border-foreground/70" : "h-11",
            )}
            variant={reconnect ? "outline" : "brand"}
          />
        ) : null}
        {!signIn && openConnections && (
          <div className="grid gap-2">
            {openrouter && (
              <h3 id={keysTitle} className="text-xs leading-5 font-semibold text-muted-foreground">
                Connexion par clé API
              </h3>
            )}
            <ul
              aria-labelledby={openrouter ? keysTitle : undefined}
              className={cn("grid gap-2.5", openrouter && "grid-cols-[repeat(auto-fit,minmax(min(100%,7.25rem),1fr))]")}
            >
              {providers.map((name) => (
                <li key={name} className="agent-provider-frame" data-provider={name}>
                  <Button
                    type="button"
                    variant="ghost"
                    className={cn(
                      providerPanelAction,
                      openrouter && "min-h-17 flex-col items-start gap-1 px-2.5 [&>svg]:self-end",
                    )}
                    onClick={() => openConnections(name)}
                  >
                    <ProviderPanelContent provider={name} detail={openrouter ? undefined : "Configurer la clé API"} />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {mode === "connect" && (
        <p className="mt-4 text-xs leading-5 text-pretty text-muted-foreground">
          Avec une connexion personnelle, les appels sont facturés par le fournisseur choisi.
        </p>
      )}
      {canChooseModel && (
        <p className="mt-2 text-xs text-muted-foreground">
          Vous pouvez aussi choisir un fournisseur connecté dans Modèles et réglages.
        </p>
      )}
    </section>
  );
}
