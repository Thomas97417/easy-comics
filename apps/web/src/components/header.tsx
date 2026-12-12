import { Link } from "@tanstack/react-router";
import { BookOpen, Layers3, LibraryBig, PanelsTopLeft, PenLine } from "lucide-react";
import { cn } from "@/lib/utils";
import { NotificationMenu } from "./comics/notification-menu";
import { buttonVariants } from "./ui/button";
import UserMenu from "./user-menu";

const navLink = "flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-semibold whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-primary focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-muted aria-[current=page]:text-primary sm:flex-row sm:gap-2 sm:px-3 sm:text-sm";
const navIcon = "size-4 shrink-0";

export function BrandLink({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      activeOptions={{ exact: true }}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-lg text-[15px] font-extrabold tracking-[-0.045em] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring",
        className,
      )}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[var(--site-ink)] bg-primary text-primary-foreground shadow-[2px_2px_0_var(--site-ink)]">
        <PanelsTopLeft className="size-[19px]" strokeWidth={2.2} aria-hidden="true" />
      </span>
      Easy Comics
    </Link>
  );
}

function AtelierLink() {
  return (
    <Link
      to="/atelier"
      aria-label="Ouvrir l’atelier"
      className={cn(
        buttonVariants(),
        "h-10 gap-2 rounded-lg border-[var(--site-ink)] px-2.5 font-extrabold shadow-[3px_3px_0_var(--site-shadow)] transition-[background-color,box-shadow,translate] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring active:translate-x-px active:translate-y-px active:shadow-[2px_2px_0_var(--site-shadow)] sm:h-11 sm:px-4 sm:text-sm",
      )}
    >
      <PenLine className={navIcon} aria-hidden="true" />
      <span className="hidden min-[375px]:inline sm:hidden">Atelier</span>
      <span className="hidden sm:inline">Ouvrir l’atelier</span>
    </Link>
  );
}

export default function Header() {
  return (
    <header id="haut-de-page" tabIndex={-1} lang="fr" className="border-b bg-background text-foreground">
      <nav
        aria-label="Navigation principale"
        className="mx-auto grid w-full max-w-[80rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-4 sm:px-8 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-x-5 lg:px-10"
      >
        <div className="col-start-1 row-start-1 flex min-h-16 items-center lg:min-h-[4.5rem]"><BrandLink /></div>
        <ul className="col-span-2 row-start-2 grid grid-cols-3 gap-1 border-t py-1.5 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:flex lg:gap-1.5 lg:border-t-0 lg:border-l lg:py-0 lg:pl-4">
          <li>
            <Link to="/decouvrir" search={{ vue: undefined }} activeOptions={{ exact: true }} className={navLink}>
              <BookOpen className={navIcon} aria-hidden="true" /> Publications
            </Link>
          </li>
          <li>
            <Link to="/decouvrir" search={{ vue: "series" }} activeOptions={{ exact: true }} className={navLink}>
              <Layers3 className={navIcon} aria-hidden="true" /> Séries
            </Link>
          </li>
          <li>
            <Link to="/mes-creations" className={navLink}>
              <LibraryBig className={navIcon} aria-hidden="true" /> Mes créations
            </Link>
          </li>
        </ul>
        <div className="col-start-2 row-start-1 flex items-center gap-2 justify-self-end sm:gap-3 lg:col-start-3">
          <NotificationMenu />
          <UserMenu guest={
            <Link
              to="/sign-in"
              className={cn(
                buttonVariants({ variant: "ghost" }),
                "h-10 rounded-lg bg-primary/10 px-2.5 font-bold text-primary transition-colors hover:bg-primary/15 hover:text-primary focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:h-11 sm:px-3.5 sm:text-sm",
              )}
            >
              Se connecter
            </Link>
          } />
          <AtelierLink />
        </div>
      </nav>
    </header>
  );
}
