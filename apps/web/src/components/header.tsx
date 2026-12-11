import { Link } from "@tanstack/react-router";
import { PanelsTopLeft, PenLine } from "lucide-react";
import { cn } from "@/lib/utils";
import { NotificationLink } from "./comics/notification-link";
import { buttonVariants } from "./ui/button";
import UserMenu from "./user-menu";

const navLink = "inline-flex min-h-9 items-center rounded-md whitespace-nowrap hover:text-primary hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring aria-[current=page]:font-semibold aria-[current=page]:text-primary";

export function BrandLink() {
  return (
    <Link
      to="/"
      activeOptions={{ exact: true }}
      className="inline-flex items-center gap-2.5 rounded-lg text-[15px] font-extrabold tracking-[-0.045em] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[var(--site-ink)] bg-primary text-primary-foreground shadow-[2px_2px_0_var(--site-ink)]">
        <PanelsTopLeft className="size-[19px]" strokeWidth={2.2} aria-hidden="true" />
      </span>
      Easy Comics
    </Link>
  );
}

function AtelierLink({ className }: { className: string }) {
  return (
    <Link
      to="/atelier"
      className={cn(
        buttonVariants(),
        "h-10 gap-2 rounded-lg border-[var(--site-ink)] px-3 font-extrabold shadow-[3px_3px_0_var(--site-shadow)] transition-[background-color,box-shadow,translate] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring active:translate-x-px active:translate-y-px active:shadow-[2px_2px_0_var(--site-shadow)] sm:h-11 sm:px-4 sm:text-sm",
        className,
      )}
    >
      <PenLine className="hidden size-4 min-[375px]:block" aria-hidden="true" />
      Ouvrir l’atelier
    </Link>
  );
}

export default function Header() {
  return (
    <header lang="fr" className="border-b bg-background text-foreground">
      <nav
        aria-label="Navigation principale"
        className="mx-auto grid w-full max-w-[80rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-4 sm:px-8 min-[820px]:min-h-[4.5rem] min-[820px]:grid-cols-[auto_minmax(0,1fr)_auto_auto] min-[820px]:gap-x-4 lg:gap-x-5 lg:px-10"
      >
        <div className="col-start-1 row-start-1 flex min-h-16 items-center"><BrandLink /></div>
        <AtelierLink className="col-start-2 row-start-1 justify-self-end min-[820px]:hidden" />
        <span aria-hidden="true" className="col-span-2 row-start-2 h-px bg-border min-[820px]:hidden" />
        <div className="col-start-1 row-start-3 flex min-h-11 items-center gap-2.5 text-xs font-medium text-muted-foreground min-[400px]:gap-4 sm:text-sm min-[820px]:col-start-2 min-[820px]:row-start-1 min-[820px]:min-h-8 min-[820px]:gap-6 min-[820px]:border-l min-[820px]:pl-5">
          <Link to="/decouvrir" className={navLink}>Découvrir</Link>
          <Link to="/" hash="fonctionnalites" activeOptions={{ exact: true, includeHash: true }} className={navLink}>
            Fonctionnalités
          </Link>
          <Link to="/" hash="premiers-pas" activeOptions={{ exact: true, includeHash: true }} className={cn(navLink, "hidden sm:inline-flex")}>
            Premiers pas
          </Link>
        </div>
        <div className="col-start-2 row-start-3 flex items-center gap-1 justify-self-end min-[820px]:col-start-3 min-[820px]:row-start-1">
          <NotificationLink />
          <UserMenu guest={
            <Link
              to="/sign-in"
              className={cn(
                buttonVariants({ variant: "ghost" }),
                "h-8 rounded-lg bg-primary/10 px-2.5 font-bold text-primary transition-colors hover:bg-primary/15 hover:text-primary focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:h-10 sm:px-3.5 sm:text-sm",
              )}
            >
              Se connecter
            </Link>
          } />
        </div>
        <AtelierLink className="col-start-4 row-start-1 hidden min-[820px]:inline-flex" />
      </nav>
    </header>
  );
}
