import { createFileRoute } from "@tanstack/react-router";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { authReturnPath } from "@/lib/auth-return";

export const Route = createFileRoute("/_auth/sign-up")({
  validateSearch: (search: Record<string, unknown>): { retour?: string } => ({
    retour: authReturnPath(search.retour),
  }),
  head: () => ({
    meta: [
      { title: "Créer un compte — Trame" },
      { name: "description", content: "Créez votre compte Trame." },
    ],
  }),
  component: SignUpRoute,
});

function SignUpRoute() {
  const { retour } = Route.useSearch();
  return <SignUpForm returnTo={retour} />;
}
