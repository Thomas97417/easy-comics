import { createFileRoute } from "@tanstack/react-router";
import { SignUpForm } from "@/components/auth/sign-up-form";

export const Route = createFileRoute("/_auth/sign-up")({
  head: () => ({
    meta: [
      { title: "Créer un compte — Easy Comics" },
      { name: "description", content: "Créez votre compte Easy Comics." },
    ],
  }),
  component: SignUpForm,
});
