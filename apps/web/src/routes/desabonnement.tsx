import { env } from "@my-better-t-app/env/web";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { followedSeriesLink } from "@/lib/comic/notifications";

export const Route = createFileRoute("/desabonnement")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" && /^[a-f0-9-]{36}$/.test(search.token) ? search.token : undefined,
    termine: search.termine === "oui" ? "oui" : undefined,
  }),
  head: () => ({
    meta: [{ title: "Alertes de chapitre — Trame" }, { name: "referrer", content: "no-referrer" }],
  }),
  component: UnsubscribePage,
});

function UnsubscribePage() {
  const { token, termine } = Route.useSearch();
  const action = new URL("/email/unsubscribe", env.VITE_CONVEX_SITE_URL);
  if (token) action.searchParams.set("token", token);
  action.searchParams.set("form", "1");
  const title = termine ? "Demande prise en compte" : token ? "Couper les alertes ?" : "Lien invalide";
  return (
    <main className="print-panel mx-auto w-full max-w-xl px-5 py-16 sm:py-24">
      <BellOff aria-hidden="true" className="mb-5 size-8 text-primary" />
      <h1 className="comic-type print-title text-4xl">{title}</h1>
      <p className="my-5 leading-6 text-muted-foreground">
        {termine ? "Vous pouvez gérer vos alertes à tout moment avec la cloche sur la fiche de la série."
          : token ? "Vous ne recevrez plus d’e-mails pour les nouveaux chapitres de cette série. Vous continuerez à la suivre dans Trame."
          : "Ouvrez le lien du dernier e-mail reçu ou modifiez vos alertes dans « Séries suivies »."}
      </p>
      {token && !termine && (
        <form action={action.href} method="post">
          <Button type="submit" variant="brand" className="mb-6 h-11 rounded-md px-5 text-sm font-bold">
            Couper les e-mails de cette série
          </Button>
        </form>
      )}
      <Link {...followedSeriesLink} className="text-sm font-semibold text-primary hover:underline">
        Gérer mes alertes
      </Link>
    </main>
  );
}
