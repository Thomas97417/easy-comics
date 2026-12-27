import { useContext, useId } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ArrowRight, KeyRound, MessagesSquare } from "lucide-react";
import { providerNames, type AgentProvider } from "@my-better-t-app/backend/agent/models";
import { directProviders, ProviderPanelContent, providerPanelAction } from "@/components/agent-access/provider-panel";
import { OpenRouterConnect } from "@/components/openrouter-connect";
import { BillingContext } from "@/components/subscription/access";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SubscriptionLink } from "./subscription-access";
import { TrameOffer } from "./trame-offer";
import type { OpenConnections } from "./types";

const compactProviderAction = cn(providerPanelAction, "h-full min-h-11 gap-1 px-2.5");

function SignIn() {
  const returnTo = useLocation({ select: (location) => location.href });
  return (
    <section className="studio-scroll-area flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 py-10 text-center">
      <div className="my-auto max-w-sm">
        <MessagesSquare aria-hidden="true" className="mx-auto mb-6 size-11 stroke-[1.4] text-primary" />
        <h2 className="text-2xl font-semibold tracking-tight text-balance">Une idée pour la suite ?</h2>
        <p className="mt-3 text-sm leading-6 text-pretty text-muted-foreground">
          Connectez-vous pour écrire un dialogue, illustrer une scène ou retravailler cette planche avec l’agent.
        </p>
        <Link to="/sign-in" search={{ retour: returnTo }}
          className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "mt-6 gap-2 rounded-full px-4 text-[13px]")}>
          Se connecter à Trame
          <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export function AgentSetup({ mode, provider = "openrouter", canChooseModel = false, openConnections }: {
  mode: "sign-in" | "connect" | "reconnect";
  provider?: AgentProvider;
  canChooseModel?: boolean;
  openConnections?: OpenConnections;
}) {
  const billing = useContext(BillingContext);
  const keysTitle = useId();
  if (mode === "sign-in") return <SignIn />;

  const reconnect = mode === "reconnect";
  const showOffer = !reconnect && billing?.enabled && !billing.subscription;
  const showRouter = !reconnect || provider === "openrouter" || provider === "trame";
  const providers = showRouter ? directProviders : [provider];
  const routerButton = showRouter && (
    <div className="agent-provider-frame" data-provider="openrouter">
      <OpenRouterConnect
        className={cn(compactProviderAction, "comic-type print-title flex-row-reverse text-base")}
        variant="ghost"
      />
    </div>
  );
  return (
    <div className={cn("mx-auto min-h-0 w-full max-w-xl overflow-y-auto px-4", reconnect ? "border-b bg-card py-3" : "flex-1 py-5")}>
      {showOffer && (
        <>
          <TrameOffer />
          <div aria-hidden="true" className="my-5 flex items-center gap-3 text-xs font-medium text-muted-foreground">
            <span className="h-px flex-1 bg-border" />ou<span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}
      <section>
        <h2 className={cn("comic-type section-title", reconnect ? "text-base" : "text-lg")}>
          {reconnect
            ? provider === "trame" ? "Abonnement Trame inactif" : providerNames[provider] + " à connecter"
            : "Utiliser mon fournisseur IA"}
        </h2>
        {!reconnect && (
          <p className="mt-2 text-xs leading-5 text-pretty text-muted-foreground">
            Votre fournisseur facture les appels de l’agent.
          </p>
        )}
        <div className={cn("grid gap-3 pe-0.5", reconnect ? "mt-2" : "mt-3")}>
          {reconnect && <SubscriptionLink />}
          {reconnect && routerButton}
          {openConnections && (
            <div className="grid gap-2">
              {showRouter && (
                <h3 id={keysTitle} className="flex items-center gap-1.5 text-xs font-semibold">
                  <KeyRound aria-hidden="true" className="size-3.5" />
                  Avec une clé API
                </h3>
              )}
              <ul
                aria-labelledby={showRouter ? keysTitle : undefined}
                className={cn("grid gap-2.5", showRouter && "grid-cols-[repeat(auto-fit,minmax(min(100%,8.125rem),1fr))]")}
              >
                {providers.map((name) => (
                  <li key={name} className="agent-provider-frame" data-provider={name}>
                    <Button
                      type="button"
                      variant="ghost"
                      className={showRouter ? compactProviderAction : providerPanelAction}
                      onClick={() => openConnections(name)}
                    >
                      <ProviderPanelContent provider={name} detail={showRouter ? undefined : "Configurer la clé API"} />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!reconnect && routerButton}
        </div>
        {canChooseModel && (
          <p className="mt-2 text-xs text-muted-foreground">
            Vous pouvez aussi choisir un fournisseur connecté dans Modèles et réglages.
          </p>
        )}
      </section>
    </div>
  );
}
