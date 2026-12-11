import { useForm } from "@tanstack/react-form";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import z from "zod";
import { AuthForm } from "@/components/auth/auth-card-content";
import { AuthField } from "@/components/auth/auth-field";
import { authClient } from "@/lib/auth-client";
import { SettingsRow, SettingsSave } from "./settings-card";

export default function UpdateEmailCard({ email }: { email: string }) {
  const { data: accounts, isLoading } = useQuery({
    queryKey: ["accounts"],
    queryFn: async () => {
      const { data } = await authClient.listAccounts();
      return data;
    },
  });
  const isSocialOnly = accounts != null && !accounts.some((account) => account.providerId === "credential");

  const form = useForm({
    defaultValues: { newEmail: email },
    onSubmit: async ({ value }) => {
      if (isLoading || isSocialOnly) return;
      try {
        const { error } = await authClient.changeEmail({ newEmail: value.newEmail });
        if (error) {
          toast.error(error.message || "Impossible de modifier l’adresse e-mail.");
          return;
        }
        toast.success("Demande de changement d’adresse enregistrée.");
      } catch {
        toast.error("Impossible de modifier l’adresse e-mail. Réessayez.");
      }
    },
    validators: {
      onSubmit: z.object({ newEmail: z.email("Saisissez une adresse e-mail valide.") }),
    },
  });

  return (
    <SettingsRow title="Adresse e-mail" description="Adresse utilisée pour vous connecter à Easy Comics.">
      <AuthForm onSubmit={form.handleSubmit}>
        <form.Field name="newEmail">
          {(field) => (
            <AuthField
              id="profile-email"
              name={field.name}
              label="Adresse e-mail"
              type="email"
              autoComplete="email"
              disabled={isLoading || isSocialOnly}
              hint={isSocialOnly ? "Cette adresse est gérée par votre fournisseur de connexion." : undefined}
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
              hideLabel
              required
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => [state.isSubmitting, !state.canSubmit || state.values.newEmail === email] as const}>
          {([busy, disabled]) => (
            <SettingsSave busy={busy} disabled={disabled || isLoading || isSocialOnly}>Modifier l’adresse</SettingsSave>
          )}
        </form.Subscribe>
      </AuthForm>
    </SettingsRow>
  );
}
