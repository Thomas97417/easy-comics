import { useForm } from "@tanstack/react-form";
import { Link, useNavigate } from "@tanstack/react-router";
import z from "zod";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { AuthForm, AuthIntro, AuthSubmit, authTextLink } from "./auth-card-content";
import { AuthField } from "./auth-field";
import { AuthProviders } from "./auth-providers";

const helpLink = "underline-offset-4 hover:text-primary hover:underline";

export function SignInForm({ returnTo }: { returnTo?: string }) {
  const navigate = useNavigate();
  const form = useForm({
    defaultValues: { email: "", password: "" },
    onSubmit: async ({ value }) => {
      await authClient.signIn.email(value, {
        onSuccess: () => {
          void navigate({ href: returnTo ?? "/", reloadDocument: true });
          toast.success("Vous êtes connecté.");
        },
        onError: ({ error }) => {
          if (error.status === 403) {
            toast.error("Vérifiez votre adresse e-mail avant de vous connecter.");
          } else {
            toast.error(error.message || error.statusText);
          }
        },
      });
    },
    validators: {
      onSubmit: z.object({
        email: z.email("Saisissez une adresse e-mail valide."),
        password: z.string().min(8, "Saisissez au moins 8 caractères."),
      }),
    },
  });

  return (
    <div className="space-y-5">
      <AuthIntro title="Connexion" />
      <AuthProviders returnTo={returnTo} />
      <AuthForm onSubmit={form.handleSubmit}>
        <form.Field name="email">
          {(field) => (
            <AuthField
              id={field.name}
              name={field.name}
              label="Adresse e-mail"
              hideLabel
              type="email"
              autoComplete="username"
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
              type="password"
              autoComplete="current-password"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
          {([canSubmit, busy]) => (
            <AuthSubmit canSubmit={canSubmit} busy={busy} busyLabel="Connexion…">Se connecter</AuthSubmit>
          )}
        </form.Subscribe>
      </AuthForm>

      <div className="space-y-4 text-center text-sm text-muted-foreground">
        <nav aria-label="Aide à la connexion" className="flex flex-wrap justify-center gap-x-4 gap-y-2">
          <Link to="/forgot-password" className={helpLink}>Mot de passe oublié ?</Link>
          <Link to="/verify-email" className={helpLink}>Vérifier mon adresse e-mail</Link>
        </nav>
        <p>
          Pas encore de compte ?{" "}
          <Link to="/sign-up" search={{ retour: returnTo }} className={authTextLink}>Créer un compte</Link>
        </p>
      </div>
    </div>
  );
}
