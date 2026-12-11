import { useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { KeyRound, Link2Off } from "lucide-react";
import { toast } from "sonner";
import z from "zod";
import { authClient } from "@/lib/auth-client";
import { AuthActionLink, AuthBackLink, AuthForm, AuthIntro, AuthSubmit } from "./auth-card-content";
import { AuthField } from "./auth-field";

export function ResetPasswordForm({ token }: { token: string }) {
  const navigate = useNavigate();
  const form = useForm({
    defaultValues: { newPassword: "", confirmPassword: "" },
    onSubmit: async ({ value }) => {
      const { error } = await authClient.resetPassword({ newPassword: value.newPassword, token });
      if (error) {
        toast.error(error.message || "La réinitialisation a échoué.");
      } else {
        toast.success("Votre mot de passe a été modifié.");
        void navigate({ to: "/sign-in" });
      }
    },
    validators: {
      onSubmit: z.object({
        newPassword: z.string().min(8, "Saisissez au moins 8 caractères."),
        confirmPassword: z.string(),
      }).refine((data) => data.newPassword === data.confirmPassword, {
        message: "Les mots de passe doivent être identiques.",
        path: ["confirmPassword"],
      }),
    },
  });

  return (
    <div className="space-y-5">
      <AuthIntro Icon={KeyRound} title="Réinitialiser le mot de passe" />
      <AuthForm onSubmit={form.handleSubmit}>
        <form.Field name="newPassword">
          {(field) => (
            <AuthField
              id={field.name}
              name={field.name}
              label="Nouveau mot de passe"
              hint="8 caractères minimum."
              type="password"
              autoComplete="new-password"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
          )}
        </form.Field>
        <form.Field name="confirmPassword">
          {(field) => (
            <AuthField
              id={field.name}
              name={field.name}
              label="Confirmer le mot de passe"
              type="password"
              autoComplete="new-password"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
          {([canSubmit, busy]) => (
            <AuthSubmit canSubmit={canSubmit} busy={busy} busyLabel="Enregistrement…">Enregistrer le mot de passe</AuthSubmit>
          )}
        </form.Subscribe>
      </AuthForm>
      <AuthBackLink />
    </div>
  );
}

export function InvalidResetLink() {
  return (
    <div className="space-y-5">
      <AuthIntro
        Icon={Link2Off}
        title="Lien invalide"
        description="Ce lien de réinitialisation est invalide ou a expiré. Demandez un nouveau lien pour réessayer."
      />
      <AuthActionLink to="/forgot-password">Demander un nouveau lien</AuthActionLink>
    </div>
  );
}
