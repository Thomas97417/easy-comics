import { createFileRoute } from "@tanstack/react-router";
import { AuthEmailForm } from "@/components/auth/auth-email-form";

export const Route = createFileRoute("/_auth/verify-email")({
  head: () => ({
    meta: [
      { title: "Vérifier votre adresse — Easy Comics" },
      { name: "description", content: "Demandez un nouveau lien de vérification de votre adresse e-mail." },
    ],
  }),
  component: VerifyEmailPage,
});

function VerifyEmailPage() {
  return <AuthEmailForm action="verify" />;
}
