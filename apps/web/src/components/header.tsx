import { Link } from "@tanstack/react-router";
import { Authenticated, Unauthenticated } from "convex/react";
import { LayoutDashboard } from "lucide-react";

import UserMenu from "./user-menu";
import { ModeToggle } from "./mode-toggle";
import { buttonVariants } from "./ui/button";

export default function Header() {
  return (
    <header lang="fr" className="border-b">
      <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex items-center gap-2 sm:gap-6">
          <Link to="/" className="text-sm font-semibold tracking-tight whitespace-nowrap sm:text-base">
            Easy Comics
          </Link>
          <Authenticated>
            <Link
              to="/dashboard"
              className="inline-flex size-8 items-center justify-center rounded-md text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 sm:size-auto [&.active]:text-foreground [&.active]:font-medium"
            >
              <LayoutDashboard aria-hidden="true" className="size-4 sm:hidden" />
              <span className="sr-only sm:not-sr-only">Tableau de bord</span>
            </Link>
          </Authenticated>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ModeToggle locale="fr" />
          <UserMenu guest={
            <Unauthenticated>
              <Link to="/sign-in" className={buttonVariants({ variant: "outline" })}>
                Se connecter
              </Link>
            </Unauthenticated>
          } />
        </div>
      </div>
    </header>
  );
}
