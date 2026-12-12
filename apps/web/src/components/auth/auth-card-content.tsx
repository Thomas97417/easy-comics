import type { ReactNode } from "react";
import { Link, useHydrated } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const authTextLink = "font-semibold text-primary underline decoration-primary/35 underline-offset-4 hover:decoration-primary";
const primaryAction = "h-12 w-full justify-between rounded-md px-4 text-sm font-semibold";

export function AuthIntro({ title, description }: { title: string; description?: string }) {
  return (
    <div className="space-y-3">
      <h1 className="comic-type print-title text-[clamp(2.5rem,5vw,3.5rem)] text-balance">
        {title}{!title.endsWith("?") && <span aria-hidden="true" className="text-brand">.</span>}
      </h1>
      {description && <p className="max-w-[42ch] text-sm leading-6 text-muted-foreground">{description}</p>}
    </div>
  );
}

export function AuthForm({ onSubmit, children }: { onSubmit: () => Promise<void>; children: ReactNode }) {
  const hydrated = useHydrated();
  return (
    <form
      method="post"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void onSubmit();
      }}
    >
      <fieldset disabled={!hydrated} className="min-w-0 space-y-4">
        {children}
      </fieldset>
    </form>
  );
}

export function AuthSubmit({
  children,
  busy,
  busyLabel,
  canSubmit,
}: { children: string; busy: boolean; busyLabel: string; canSubmit: boolean }) {
  return (
    <Button type="submit" variant="secondary" className={primaryAction} disabled={!canSubmit || busy}>
      {busy ? busyLabel : children}
      <ArrowRight aria-hidden="true" />
    </Button>
  );
}

export function AuthActionLink({ to, children }: { to: "/sign-in" | "/forgot-password"; children: string }) {
  return (
    <Link to={to} className={cn(buttonVariants({ variant: "secondary" }), primaryAction)}>
      {children}
      <ArrowRight aria-hidden="true" />
    </Link>
  );
}

export function AuthBackLink() {
  return (
    <Link to="/sign-in" className={cn(authTextLink, "inline-flex min-h-8 items-center gap-2 text-sm")}>
      <ArrowLeft aria-hidden="true" className="size-4" />
      Retour à la connexion
    </Link>
  );
}
