import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Menu, PencilLine, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLink } from "./brand-link";
import { comicWidth } from "./comics/comic-layout";
import { useDiscoverReturn } from "./comics/discover/use-discover-return";
import { NotificationMenu } from "./comics/notification-menu";
import { HeaderSearch } from "./comics/search/header-search";
import { Button, buttonVariants } from "./ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import UserMenu from "./user-menu";

function useNavigationLinks() {
  const discover = useDiscoverReturn({});
  return [
    { label: "Accueil", to: "/" },
    { label: "Mes créations", to: "/mes-creations" },
    { label: "Découvrir", to: "/decouvrir", ...discover },
    { label: "Bibliothèque", to: "/bibliotheque" },
  ] as const;
}

function MobileNavigation({ links }: { links: ReturnType<typeof useNavigationLinks> }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Menu de navigation"
        render={<Button type="button" variant="ghost" size="icon" className="size-10 rounded-md min-[1180px]:hidden" />}
      >
        <Menu className="size-6" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 rounded-lg border p-1.5 shadow-lg">
        {links.map(({ label, ...props }) => (
          <DropdownMenuItem
            key={label} render={<Link {...props} activeOptions={{ exact: true, includeSearch: false }} />}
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
  const links = useNavigationLinks();
  return (
    <header id="haut-de-page" tabIndex={-1} className="border-b bg-background">
      <nav
        aria-label="Navigation principale"
        className={cn(comicWidth, "flex min-h-16 items-center gap-1 px-3 max-[360px]:[&_.brand-name]:hidden sm:min-h-20 sm:gap-3 lg:gap-5 xl:gap-8")}
      >
        <BrandLink />
        <ul className="ml-auto hidden shrink-0 items-center gap-5 min-[1180px]:flex xl:gap-6">
          {links.map(({ label, ...props }) => (
            <li key={label}>
              <Link {...props} activeOptions={{ exact: true, includeSearch: false }} className="site-nav-link">{label}</Link>
            </li>
          ))}
        </ul>
        <HeaderSearch />
        <div className="flex shrink-0 items-center gap-1 sm:gap-3 xl:gap-5">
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
            className={cn(buttonVariants({ variant: "brand" }), "mb-[3px] h-auto gap-2 self-stretch rounded-md px-2.5 text-sm font-semibold sm:px-5")}
          >
            <span className="hidden min-[420px]:inline sm:hidden">Atelier</span>
            <span className="hidden sm:inline">Ouvrir l’atelier</span>
            <ArrowUpRight aria-hidden="true" className="hidden size-[18px] min-[420px]:block" />
            <PencilLine aria-hidden="true" className="size-[18px] min-[420px]:hidden" />
          </Link>
          <MobileNavigation links={links} />
        </div>
      </nav>
    </header>
  );
}
