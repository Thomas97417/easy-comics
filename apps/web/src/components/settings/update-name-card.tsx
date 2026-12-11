import { useForm } from "@tanstack/react-form";
import { toast } from "sonner";
import z from "zod";
import { AuthForm } from "@/components/auth/auth-card-content";
import { AuthField } from "@/components/auth/auth-field";
import { authClient } from "@/lib/auth-client";
import { SettingsRow, SettingsSave } from "./settings-card";

export default function UpdateNameCard({ name }: { name: string }) {
  const form = useForm({
    defaultValues: { name },
    onSubmit: async ({ value }) => {
      try {
        const { error } = await authClient.updateUser({ name: value.name });
        if (error) {
          toast.error(error.message || "Impossible d’enregistrer le nom.");
          return;
        }
        toast.success("Nom enregistré.");
      } catch {
        toast.error("Impossible d’enregistrer le nom. Réessayez.");
      }
    },
    validators: {
      onSubmit: z.object({ name: z.string().min(2, "Saisissez un nom d’au moins 2 caractères.") }),
    },
  });

  return (
    <SettingsRow title="Nom affiché" description="Ce nom apparaît dans votre menu de compte.">
      <AuthForm onSubmit={form.handleSubmit}>
        <form.Field name="name">
          {(field) => (
            <AuthField
              id="profile-name"
              name={field.name}
              label="Nom affiché"
              autoComplete="name"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
              hideLabel
              required
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => [state.isSubmitting, !state.canSubmit || state.values.name === name] as const}>
          {([busy, disabled]) => <SettingsSave busy={busy} disabled={disabled}>Enregistrer le nom</SettingsSave>}
        </form.Subscribe>
      </AuthForm>
    </SettingsRow>
  );
}
