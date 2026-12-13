import { Link, useLocation } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { OpenRouterConnect } from "@/components/openrouter-connect";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AgentSetup({ mode }: { mode: "sign-in" | "connect" | "reconnect" }) {
  const returnTo = useLocation({ select: (location) => location.href });
  const signIn = mode === "sign-in";
  const reconnect = mode === "reconnect";
  return (
    <section
      className={cn("min-h-0 overflow-y-auto px-4", reconnect ? "border-b bg-card py-3" : "flex-1 py-5")}
    >
      <h2 className={cn("comic-type section-title", reconnect ? "text-base" : "text-[1.35rem]")}>
        {signIn ? "Compte Trame" : reconnect ? "OpenRouter déconnecté" : "Compte OpenRouter"}
      </h2>
      {!reconnect && (
        <p className="mt-2.5 text-[13px] leading-5 text-pretty text-muted-foreground">
          {signIn
            ? "Connectez-vous pour associer OpenRouter et utiliser l’agent dans l’atelier."
            : "Associez votre compte pour utiliser vos crédits OpenRouter dans le chat et pour les illustrations."}
        </p>
      )}
      <div className={reconnect ? "mt-2" : "mt-4"}>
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
        ) : (
          <OpenRouterConnect
            className={cn("w-full flex-row-reverse justify-between px-3", reconnect && "h-8")}
            variant={reconnect ? "outline" : "brand"}
          />
        )}
      </div>
    </section>
  );
}
