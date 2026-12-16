import { Link, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { BrandLink } from "@/components/brand-link";
import { buttonVariants } from "@/components/ui/button";

export function StudioMessage({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="flex items-center border-b px-2.5 sm:px-5"><BrandLink compact /></header>
      <main className="row-start-3 grid place-items-center px-6 text-center">
        <div className="space-y-4">{children}</div>
      </main>
    </>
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
