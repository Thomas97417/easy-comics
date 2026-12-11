import { createFileRoute } from "@tanstack/react-router";
import { InvalidResetLink, ResetPasswordForm } from "@/components/auth/reset-password-form";

export const Route = createFileRoute("/_auth/reset-password")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" ? search.token : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Réinitialiser le mot de passe — Easy Comics" },
      { name: "description", content: "Choisissez un nouveau mot de passe pour votre compte Easy Comics." },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token } = Route.useSearch();
  return token ? <ResetPasswordForm token={token} /> : <InvalidResetLink />;
}
