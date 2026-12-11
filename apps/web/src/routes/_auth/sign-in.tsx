import { createFileRoute } from "@tanstack/react-router";
import { SignInForm } from "@/components/auth/sign-in-form";

export const Route = createFileRoute("/_auth/sign-in")({
  head: () => ({
    meta: [
      { title: "Connexion — Easy Comics" },
      { name: "description", content: "Connectez-vous à votre compte Easy Comics." },
    ],
  }),
  component: SignInForm,
});
