import { createFileRoute } from "@tanstack/react-router";
import { AuthEmailForm } from "@/components/auth/auth-email-form";

export const Route = createFileRoute("/_auth/forgot-password")({
  head: () => ({
    meta: [
      { title: "Mot de passe oublié — Easy Comics" },
      { name: "description", content: "Demandez un lien pour réinitialiser votre mot de passe." },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  return <AuthEmailForm action="reset" />;
}
