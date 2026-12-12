import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Menu, PencilLine, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLink } from "./brand-link";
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

function MobileNavigation() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Menu de navigation"
        render={<Button type="button" variant="ghost" size="icon" className="size-10 rounded-md lg:hidden" />}
      >
        <Menu className="size-6" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 rounded-lg border p-1.5 shadow-lg">
        {links.map(({ label, ...props }) => (
          <DropdownMenuItem
            key={label} render={<Link {...props} activeOptions={{ exact: true }} />}
            className="min-h-11 cursor-pointer rounded-sm px-3 text-sm font-medium aria-[current=page]:bg-accent aria-[current=page]:text-primary"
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
    <header id="haut-de-page" tabIndex={-1} className="border-b bg-background">
      <nav aria-label="Navigation principale" className={cn(comicWidth, "flex min-h-16 items-center gap-1 px-3 sm:min-h-20 sm:gap-2")}>
        <BrandLink />
        <ul className="mx-auto hidden items-center gap-6 lg:flex xl:gap-10">
          {links.map(({ label, ...props }) => (
            <li key={label}>
              <Link {...props} activeOptions={{ exact: true }} className="site-nav-link">{label}</Link>
            </li>
          ))}
        </ul>
        <div className="ml-auto flex items-center gap-1 sm:gap-4 lg:ml-0 lg:gap-3 xl:gap-6">
          <NotificationMenu />
          <UserMenu guest={
            <Link
              to="/sign-in"
              aria-label="Se connecter"
              className="inline-flex min-h-11 min-w-10 items-center justify-center gap-2 text-sm font-semibold hover:text-primary"
            >
              <UserRound className="size-[18px]" aria-hidden="true" />
              <span className="hidden sm:inline">Se connecter</span>
            </Link>
          } />
          <Link
            to="/atelier"
            aria-label="Ouvrir l’atelier"
            className={cn(buttonVariants({ variant: "secondary" }), "h-10 gap-2 rounded-md px-2.5 text-sm font-semibold sm:h-11 sm:px-5")}
          >
            <span className="hidden min-[370px]:inline sm:hidden">Atelier</span>
            <span className="hidden sm:inline">Ouvrir l’atelier</span>
            <ArrowUpRight aria-hidden="true" className="hidden size-[18px] min-[370px]:block" />
            <PencilLine aria-hidden="true" className="size-[18px] min-[370px]:hidden" />
          </Link>
          <MobileNavigation />
        </div>
      </nav>
    </header>
  );
}
