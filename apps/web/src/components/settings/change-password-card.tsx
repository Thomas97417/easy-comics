import { useForm } from "@tanstack/react-form";
import { toast } from "sonner";
import z from "zod";
import { AuthForm } from "@/components/auth/auth-card-content";
import { AuthField } from "@/components/auth/auth-field";
import { authClient } from "@/lib/auth-client";
import { SettingsPanel, SettingsRow, SettingsSave } from "./settings-card";

export default function ChangePasswordCard() {
  const form = useForm({
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    onSubmit: async ({ value }) => {
      try {
        const { error } = await authClient.changePassword({
          currentPassword: value.currentPassword,
          newPassword: value.newPassword,
          revokeOtherSessions: true,
        });
        if (error) {
          toast.error(error.message || "Impossible de modifier le mot de passe.");
          return;
        }
        toast.success("Mot de passe modifié.");
        form.reset();
      } catch {
        toast.error("Impossible de modifier le mot de passe. Réessayez.");
      }
    },
    validators: {
      onSubmit: z
        .object({
          currentPassword: z.string().min(1, "Saisissez le mot de passe actuel."),
          newPassword: z.string().min(8, "Saisissez au moins 8 caractères."),
          confirmPassword: z.string(),
        })
        .refine((value) => value.newPassword === value.confirmPassword, {
          message: "Les mots de passe doivent être identiques.",
          path: ["confirmPassword"],
        }),
    },
  });

  return (
    <SettingsPanel>
      <SettingsRow
        title="Mot de passe"
        description="Le changement de mot de passe déconnecte vos autres appareils."
      >
        <AuthForm onSubmit={form.handleSubmit}>
          <form.Field name="currentPassword">
            {(field) => (
              <AuthField
                id="settings-current-password"
                name={field.name}
                label="Mot de passe actuel"
                type="password"
                placeholder="Votre mot de passe"
                autoComplete="current-password"
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
            )}
          </form.Field>

          <form.Field name="newPassword">
            {(field) => (
              <AuthField
                id="settings-new-password"
                name={field.name}
                label="Nouveau mot de passe"
                type="password"
                placeholder="Choisissez le nouveau"
                autoComplete="new-password"
                hint="8 caractères minimum."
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
                id="settings-confirm-password"
                name={field.name}
                label="Confirmer le mot de passe"
                type="password"
                placeholder="Saisissez-le à nouveau"
                autoComplete="new-password"
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
            )}
          </form.Field>

          <form.Subscribe selector={(state) => [state.isSubmitting, !state.canSubmit || state.isPristine] as const}>
            {([busy, disabled]) => (
              <SettingsSave busy={busy} disabled={disabled}>Modifier le mot de passe</SettingsSave>
            )}
          </form.Subscribe>
        </AuthForm>
      </SettingsRow>
    </SettingsPanel>
  );
}
