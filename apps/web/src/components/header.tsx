import { Link } from "@tanstack/react-router";
import { Menu, Pencil, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { comicWidth } from "./comics/comic-layout";
import { NotificationMenu } from "./comics/notification-menu";
import { Button, buttonVariants } from "./ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import UserMenu from "./user-menu";

const links = [
  { label: "Accueil", to: "/" },
  { label: "Publications", to: "/decouvrir", search: { vue: undefined } },
  { label: "Séries", to: "/decouvrir", search: { vue: "series" } },
  { label: "Mes créations", to: "/mes-creations" },
] as const;

export function BrandLink({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      activeOptions={{ exact: true }}
      className={cn("comic-type comic-brand text-[1.75rem] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:text-[2.4rem]", className)}
    >
      Easy <span>Comics</span>
    </Link>
  );
}

function MobileNavigation() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Menu de navigation"
        render={<Button type="button" variant="ghost" size="icon" className="size-10 rounded-md lg:hidden" />}
      >
        <Menu className="size-6" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 rounded-lg border-2 border-(--site-ink) p-1.5 shadow-[3px_3px_var(--site-ink)]">
        {links.map(({ label, ...props }) => (
          <DropdownMenuItem
            key={label} render={<Link {...props} activeOptions={{ exact: true }} />}
            className="min-h-11 cursor-pointer rounded-sm px-3 text-sm font-bold aria-[current=page]:bg-accent"
          >
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function Header() {
  return (
    <header id="haut-de-page" tabIndex={-1} className="border-b-[3px] border-(--site-ink) bg-background">
      <nav aria-label="Navigation principale" className={cn(comicWidth, "flex min-h-16 items-center justify-between gap-1 px-3 sm:min-h-[4.75rem] sm:gap-2")}>
        <BrandLink className="text-[clamp(1.35rem,6.8vw,1.8rem)]" />
        <ul className="hidden items-center gap-6 lg:flex xl:gap-9">
          {links.map(({ label, ...props }) => (
            <li key={label}>
              <Link {...props} activeOptions={{ exact: true }} className="site-nav-link">{label}</Link>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2 sm:gap-3 lg:gap-4 xl:gap-6">
          <NotificationMenu />
          <UserMenu guest={
            <Link
              to="/sign-in"
              aria-label="Se connecter"
              className="flex min-h-11 min-w-10 items-center justify-center gap-2 text-sm font-bold hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <UserRound className="size-[19px]" strokeWidth={2.4} aria-hidden="true" />
              <span className="hidden sm:inline">Se connecter</span>
            </Link>
          } />
          <Link
            to="/atelier"
            aria-label="Ouvrir l’atelier"
            className={cn(buttonVariants(), "ink-button h-10 gap-2 bg-(--site-yellow) px-2.5 text-(--site-ink) [a]:hover:bg-(--site-yellow) sm:h-11 sm:px-4 sm:text-sm")}
          >
            <Pencil aria-hidden="true" strokeWidth={2.5} />
            <span className="hidden min-[400px]:inline sm:hidden">Atelier</span>
            <span className="hidden sm:inline">Ouvrir l’atelier</span>
          </Link>
          <MobileNavigation />
        </div>
      </nav>
    </header>
  );
}
