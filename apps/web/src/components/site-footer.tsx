import { Link } from "@tanstack/react-router";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { ThemeSwitcher } from "./theme-switcher";
import { BrandLink } from "./brand-link";
import { comicWidth } from "./comics/comic-layout";

const links = [
  { label: "Publications", to: "/decouvrir", search: { vue: undefined } },
  { label: "Séries", to: "/decouvrir", search: { vue: "series" } },
  { label: "Mes créations", to: "/mes-creations" },
  { label: "Notifications", to: "/notifications" },
  { label: "Atelier", to: "/atelier" },
] as const;

export default function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#151514] text-white">
      <div className={cn(comicWidth, "grid grid-cols-[1fr_auto] items-center gap-y-5 py-8 lg:grid-cols-[auto_1fr_auto] lg:py-11")}>
        <div><BrandLink /></div>
        <nav aria-label="Navigation de pied de page" className="col-span-2 grid grid-cols-2 gap-x-6 text-sm font-medium sm:flex sm:flex-wrap sm:gap-x-8 lg:col-span-1 lg:justify-center">
          {links.map(({ label, ...props }) => (
            <Link key={label} {...props} activeOptions={{ exact: true }} className="flex min-h-11 items-center hover:text-brand">{label}</Link>
          ))}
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
