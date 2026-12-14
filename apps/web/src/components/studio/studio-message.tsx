import { Link, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";

export function StudioMessage({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-svh place-items-center px-6 text-center">
      <div className="space-y-4">{children}</div>
    </main>
  );
}

export function StudioSignIn() {
  const returnTo = useLocation({ select: (location) => location.href });
  return (
    <StudioMessage>
      <p>Connectez-vous pour ouvrir vos créations.</p>
      <Link to="/sign-in" search={{ retour: returnTo }} className={buttonVariants()}>Se connecter</Link>
    </StudioMessage>
  );
}
