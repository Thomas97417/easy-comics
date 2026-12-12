import { Link, useLocation } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { OpenRouterConnect } from "@/components/openrouter-connect";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AgentSetup({ signIn = false }: { signIn?: boolean }) {
  const returnTo = useLocation({ select: (location) => location.href });
  return (
    <div className="max-h-full shrink-0 overflow-y-auto p-3">
      <section className="grid gap-3 rounded-xl border bg-muted/40 p-4">
        <span className="grid size-9 place-items-center rounded-lg bg-accent text-primary" aria-hidden="true">
          <Sparkles className="size-4" />
        </span>
        <div className="grid gap-1">
          <h2 className="text-sm font-bold">Activer l’agent IA</h2>
          <p className="text-xs leading-5 text-muted-foreground">
            {signIn
              ? "Connectez-vous à Easy Comics, puis associez OpenRouter pour créer des planches et des images."
              : "Associez votre compte OpenRouter pour créer des planches et des images dans l’atelier."}
          </p>
        </div>
        {signIn ? (
          <Link
            to="/sign-in"
            search={{ retour: returnTo }}
            className={cn(buttonVariants({ size: "lg" }), "rounded-lg")}
          >
            Se connecter à Easy Comics
          </Link>
        ) : (
          <>
            <OpenRouterConnect className="w-full" />
            <p className="text-[11px] leading-4 text-muted-foreground">
              Le chat et les images utilisent vos crédits OpenRouter.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
