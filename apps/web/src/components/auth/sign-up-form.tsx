import { useForm } from "@tanstack/react-form";
import { Link, useNavigate } from "@tanstack/react-router";
import z from "zod";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { AuthForm, AuthIntro, AuthSubmit, authTextLink } from "./auth-card-content";
import { AuthField } from "./auth-field";
import { AuthProviders } from "./auth-providers";

const passwordRequirements = "8 caractères minimum, dont une majuscule, une minuscule, un chiffre et un caractère spécial.";

export function SignUpForm({ returnTo }: { returnTo?: string }) {
  const navigate = useNavigate();
  const form = useForm({
    defaultValues: { name: "", email: "", password: "" },
    onSubmit: async ({ value }) => {
      const callbackURL = returnTo ? `/sign-in?retour=${encodeURIComponent(returnTo)}` : undefined;
      await authClient.signUp.email({ ...value, callbackURL }, {
        onSuccess: () => {
          void navigate({ to: "/" });
          toast.success("Compte créé", "Consultez votre messagerie pour vérifier votre adresse.");
        },
        onError: ({ error }) => {
          toast.error(error.message || error.statusText);
        },
      });
    },
    validators: {
      onSubmit: z.object({
        name: z.string().min(2, "Saisissez un nom d’au moins 2 caractères."),
        email: z.email("Saisissez une adresse e-mail valide."),
        password: z.string().regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/, passwordRequirements),
      }),
    },
  });

  return (
    <div className="space-y-5">
      <AuthIntro title="Créer un compte" />
      <AuthProviders returnTo={returnTo} />
      <AuthForm onSubmit={form.handleSubmit}>
        <form.Field name="name">
          {(field) => (
            <AuthField
              id={field.name}
              name={field.name}
              label="Nom affiché"
              hideLabel
              autoComplete="name"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
              required
            />
          )}
        </form.Field>
        <form.Field name="email">
          {(field) => (
            <AuthField
              id={field.name}
              name={field.name}
              label="Adresse e-mail"
              hideLabel
              type="email"
              autoComplete="email"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
              required
            />
          )}
        </form.Field>
        <form.Field name="password">
          {(field) => (
            <AuthField
              id={field.name}
              name={field.name}
              label="Mot de passe"
              hideLabel
              hint={passwordRequirements}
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
            <AuthSubmit canSubmit={canSubmit} busy={busy} busyLabel="Création du compte…">Créer mon compte</AuthSubmit>
          )}
        </form.Subscribe>
      </AuthForm>

      <p className="text-center text-sm text-muted-foreground">
        Vous avez déjà un compte ?{" "}
        <Link to="/sign-in" search={{ retour: returnTo }} className={authTextLink}>Se connecter</Link>
      </p>
    </div>
  );
}
