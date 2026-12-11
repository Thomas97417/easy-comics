import { Link } from "@tanstack/react-router";
import { PanelsTopLeft, PenLine } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "./ui/button";
import UserMenu from "./user-menu";

const navLink = "inline-flex min-h-9 items-center rounded-md hover:text-primary hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

export function BrandLink({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      to="/"
      activeOptions={{ exact: true }}
      className="inline-flex items-center gap-2.5 rounded-lg text-[15px] font-extrabold tracking-[-0.045em] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[var(--site-ink)] bg-primary text-primary-foreground shadow-[2px_2px_0_var(--site-ink)]">
        <PanelsTopLeft className="size-[19px]" strokeWidth={2.2} aria-hidden="true" />
      </span>
      <span className={compact ? "sr-only min-[390px]:not-sr-only" : undefined}>Easy Comics</span>
    </Link>
  );
}

export default function Header() {
  return (
    <header lang="fr" className="border-b bg-background text-foreground">
      <nav
        aria-label="Navigation principale"
        className="mx-auto grid min-h-[4.5rem] w-full max-w-[80rem] grid-cols-[1fr_auto] items-center gap-3 px-4 sm:px-8 lg:grid-cols-[1fr_auto_1fr] lg:gap-4 lg:px-10"
      >
        <div><BrandLink compact /></div>
        <div className="hidden items-center gap-6 text-sm font-medium text-muted-foreground lg:flex">
          <Link to="/" hash="fonctionnalites" activeOptions={{ exact: true, includeHash: true }} className={navLink}>
            Fonctionnalités
          </Link>
          <Link to="/" hash="premiers-pas" activeOptions={{ exact: true, includeHash: true }} className={navLink}>
            Premiers pas
          </Link>
        </div>
        <div className="flex items-center gap-1.5 justify-self-end sm:gap-2">
          <Link
            to="/atelier"
            aria-label="Ouvrir l’atelier"
            className={cn(
              buttonVariants(),
              "h-10 gap-2 rounded-lg border-[var(--site-ink)] px-3 font-extrabold shadow-[3px_3px_0_var(--site-shadow)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring active:translate-x-px active:translate-y-px active:shadow-[2px_2px_0_var(--site-shadow)] sm:h-11 sm:px-4 sm:text-sm",
            )}
          >
            <PenLine className="hidden size-4 min-[500px]:block" aria-hidden="true" />
            <span className="min-[500px]:hidden">L’atelier</span>
            <span className="hidden min-[500px]:inline">Ouvrir l’atelier</span>
          </Link>
          <UserMenu guest={
            <Link
              to="/sign-in"
              className={cn(
                buttonVariants({ variant: "ghost" }),
                "h-9 rounded-lg bg-primary/10 px-3 font-bold text-primary hover:bg-primary/15 hover:text-primary focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:h-10 sm:px-4",
              )}
            >
              Se connecter
            </Link>
          } />
        </div>
      </nav>
    </header>
  );
}
