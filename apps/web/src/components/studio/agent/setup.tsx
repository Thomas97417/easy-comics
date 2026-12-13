import { Link, useLocation } from "@tanstack/react-router";
import { ArrowRight, Link2, LogIn } from "lucide-react";
import { OpenRouterConnect } from "@/components/openrouter-connect";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AgentSetup({ mode }: { mode: "sign-in" | "connect" | "reconnect" }) {
  const returnTo = useLocation({ select: (location) => location.href });
  const signIn = mode === "sign-in";
  const reconnect = mode === "reconnect";
  const Icon = signIn ? LogIn : Link2;
  return (
    <section className={cn("min-h-0 overflow-y-auto px-4", reconnect ? "border-b py-3" : "flex-1 py-5")}>
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg border bg-muted/60 text-primary">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <h2 className="text-[13px] leading-5 font-semibold">
          {signIn ? "Compte Easy Comics" : reconnect ? "OpenRouter déconnecté" : "Compte OpenRouter"}
        </h2>
      </div>
      {!reconnect && (
        <p className="mt-3 text-[13px] leading-5 text-muted-foreground">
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
            className={cn(buttonVariants({ size: "lg" }), "w-full justify-between rounded-lg px-3")}
          >
            Se connecter à Easy Comics
            <ArrowRight aria-hidden="true" />
          </Link>
        ) : (
          <OpenRouterConnect
            className={cn("w-full flex-row-reverse justify-between px-3", reconnect && "h-8")}
            variant={reconnect ? "outline" : "default"}
          />
        )}
      </div>
    </section>
  );
}
