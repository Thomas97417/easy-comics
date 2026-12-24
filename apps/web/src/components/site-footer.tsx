import { Link } from "@tanstack/react-router";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { ThemeSwitcher } from "./theme-switcher";
import { BrandLink } from "./brand-link";
import { comicWidth } from "./comics/comic-layout";
import { useDiscoverReturn } from "./comics/discover/use-discover-return";

export default function SiteFooter() {
  const discover = useDiscoverReturn({});
  const links = [
    { label: "Atelier", to: "/atelier" },
    { label: "Mes créations", to: "/mes-creations" },
    { label: "Découvrir", to: "/decouvrir", ...discover },
    { label: "Collections", to: "/tags", preload: false },
    { label: "Notifications", to: "/notifications" },
  ] as const;
  return (
    <footer className="border-t border-white/10 bg-[#151514] text-white">
      <div className={cn(comicWidth, "grid grid-cols-[1fr_auto] items-center gap-y-5 py-8 lg:grid-cols-[auto_1fr_auto] lg:py-11")}>
        <div><BrandLink /></div>
        <nav aria-label="Navigation de pied de page" className="col-span-2 text-sm font-medium lg:col-span-1">
          <div className="grid grid-cols-2 gap-x-6 sm:flex sm:flex-wrap sm:gap-x-8 lg:justify-center">
            {links.map(({ label, ...props }) => (
              <Link key={label} {...props} activeOptions={{ exact: true, includeSearch: false }} className="flex min-h-11 items-center hover:text-brand">{label}</Link>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-6 text-[13px] text-white/65 lg:justify-center">
            <Link to="/policy" className="py-2 hover:text-brand">Confidentialité</Link>
            <Link to="/terms" className="py-2 hover:text-brand">Conditions d’utilisation</Link>
          </div>
        </nav>
        <div className="col-start-2 row-start-1 flex items-center gap-2 sm:gap-4 lg:col-start-3">
          <ThemeSwitcher />
          <a
            href="#haut-de-page" aria-label="Retour en haut"
            className="grid size-10 place-items-center rounded-full border border-white/30 hover:border-white sm:size-11"
          >
            <ArrowUp className="size-5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </footer>
  );
}
