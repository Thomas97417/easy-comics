import { useForm } from "@tanstack/react-form";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogIn } from "lucide-react";
import { toast } from "sonner";
import z from "zod";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { AuthForm, AuthIntro, AuthSubmit, authTextLink } from "./auth-card-content";
import { AuthField } from "./auth-field";
import { AuthProviders } from "./auth-providers";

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
      <AuthIntro Icon={LogIn} title="Connexion" />
      <AuthForm onSubmit={form.handleSubmit}>
        <form.Field name="email">
          {(field) => (
            <AuthField
              id={field.name}
              name={field.name}
              label="Adresse e-mail"
              type="email"
              autoComplete="username"
              placeholder="vous@exemple.fr"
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
              labelAction={
                <Link to="/forgot-password" className={cn(authTextLink, "text-xs")}>
                  Mot de passe oublié ?
                </Link>
              }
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

      <AuthProviders returnTo={returnTo} />

      <div className="flex flex-wrap justify-between gap-x-4 gap-y-2 border-t pt-4 text-sm">
        <Link to="/sign-up" search={{ retour: returnTo }} className={authTextLink}>Créer un compte</Link>
        <Link to="/verify-email" className={authTextLink}>Vérifier mon adresse e-mail</Link>
      </div>
    </div>
  );
}
