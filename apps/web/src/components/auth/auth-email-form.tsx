import { useForm } from "@tanstack/react-form";
import { useState } from "react";
import z from "zod";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { AuthActionLink, AuthBackLink, AuthForm, AuthIntro, AuthSubmit } from "./auth-card-content";
import { AuthField } from "./auth-field";

const emailActions = {
  reset: {
    title: "Mot de passe oublié ?",
    description: "Saisissez votre adresse e-mail pour recevoir un lien de réinitialisation.",
    sent: "Si un compte est associé à cette adresse, un lien de réinitialisation vous a été envoyé.",
    request: (email: string) => authClient.requestPasswordReset({ email, redirectTo: "/reset-password" }),
  },
  verify: {
    title: "Vérifier votre adresse",
    description: "Saisissez l’adresse e-mail de votre compte pour recevoir un lien de vérification.",
    sent: "Si un compte est associé à cette adresse, un lien de vérification vous a été envoyé.",
    request: (email: string) => authClient.sendVerificationEmail({ email, callbackURL: "/sign-in" }),
  },
};

export function AuthEmailForm({ action }: { action: keyof typeof emailActions }) {
  const { title, description, sent, request } = emailActions[action];
  const [submitted, setSubmitted] = useState(false);
  const form = useForm({
    defaultValues: { email: "" },
    onSubmit: async ({ value }) => {
      try {
        const { error } = await request(value.email);
        if (error?.status === 429) {
          toast.error(error.message || "Trop de demandes. Réessayez dans quelques instants.");
          return;
        }
        if (error) throw error;
        setSubmitted(true);
      } catch {
        toast.error("L’envoi a échoué. Réessayez.");
      }
    },
    validators: {
      onSubmit: z.object({ email: z.email("Saisissez une adresse e-mail valide.") }),
    },
  });

  if (submitted) {
    return (
      <div className="space-y-5">
        <div role="status">
          <AuthIntro title="Vérifiez votre boîte mail" description={sent} />
        </div>
        <AuthActionLink to="/sign-in">Retour à la connexion</AuthActionLink>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <AuthIntro title={title} description={description} />
      <AuthForm onSubmit={form.handleSubmit}>
        <form.Field name="email">
          {(field) => (
            <AuthField
              id={field.name}
              name={field.name}
              label="Adresse e-mail"
              type="email"
              autoComplete="email"
              placeholder="vous@exemple.fr"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
              required
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
          {([canSubmit, busy]) => (
            <AuthSubmit canSubmit={canSubmit} busy={busy} busyLabel="Envoi…">Envoyer le lien</AuthSubmit>
          )}
        </form.Subscribe>
      </AuthForm>
      <AuthBackLink />
    </div>
  );
}
