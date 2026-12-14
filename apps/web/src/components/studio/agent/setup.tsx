import { Link, useLocation } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { providerNames, type AgentProvider } from "@my-better-t-app/backend/agent/models";
import { OpenRouterConnect } from "@/components/openrouter-connect";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { OpenConnections } from "./types";

export function AgentSetup({ mode, provider = "openrouter", canChooseModel = false, openConnections }: {
  mode: "sign-in" | "connect" | "reconnect";
  provider?: AgentProvider;
  canChooseModel?: boolean;
  openConnections?: OpenConnections;
}) {
  const returnTo = useLocation({ select: (location) => location.href });
  const signIn = mode === "sign-in";
  const reconnect = mode === "reconnect";
  const openrouter = provider === "openrouter";
  return (
    <section
      className={cn("min-h-0 overflow-y-auto px-4", reconnect ? "border-b bg-card py-3" : "flex-1 py-5")}
    >
      <h2 className={cn("comic-type section-title", reconnect ? "text-base" : "text-[1.35rem]")}>
        {signIn ? "Compte Trame" : reconnect ? `${providerNames[provider]} à connecter` : "Connecter un fournisseur IA"}
      </h2>
      {!reconnect && (
        <p className="mt-2.5 text-[13px] leading-5 text-pretty text-muted-foreground">
          {signIn
            ? "Connectez-vous à Trame pour utiliser l’agent dans l’atelier."
            : "Associez OpenRouter ou utilisez votre clé API Gemini ou OpenAI pour facturer les appels sur votre compte."}
        </p>
      )}
      <div className={cn("grid gap-2", reconnect ? "mt-2" : "mt-4")}>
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
            className={cn("w-full flex-row-reverse justify-between px-3", reconnect && "h-8")}
            variant={reconnect ? "outline" : "brand"}
          />
        ) : null}
        {!signIn && openConnections && (
          <Button
            type="button"
            variant={openrouter ? "outline" : "brand"}
            className="cursor-pointer rounded-md font-semibold"
            onClick={() => openConnections(openrouter ? undefined : provider)}
          >
            {openrouter ? "Configurer Gemini ou OpenAI" : `Configurer ${providerNames[provider]}`}
          </Button>
        )}
      </div>
      {canChooseModel && (
        <p className="mt-2 text-xs text-muted-foreground">
          Vous pouvez aussi choisir un fournisseur connecté dans Modèles et réglages.
        </p>
      )}
    </section>
  );
}
