import { createFileRoute } from "@tanstack/react-router";
import { SignInForm } from "@/components/auth/sign-in-form";
import { authReturnPath } from "@/lib/auth-return";

export const Route = createFileRoute("/_auth/sign-in")({
  validateSearch: (search: Record<string, unknown>): { retour?: string } => ({
    retour: authReturnPath(search.retour),
  }),
  head: () => ({
    meta: [
      { title: "Connexion — Easy Comics" },
      { name: "description", content: "Connectez-vous à votre compte Easy Comics." },
    ],
  }),
  component: SignInRoute,
});

function SignInRoute() {
  const { retour } = Route.useSearch();
  return <SignInForm returnTo={retour} />;
}
