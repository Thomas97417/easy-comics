import { Link } from "@tanstack/react-router";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { comicWidth } from "./comics/comic-layout";
import { BrandLink } from "./header";

const links = [
  { label: "Publications", to: "/decouvrir", search: { vue: undefined } },
  { label: "Séries", to: "/decouvrir", search: { vue: "series" } },
  { label: "Mes créations", to: "/mes-creations" },
  { label: "Notifications", to: "/notifications" },
  { label: "Atelier", to: "/atelier" },
] as const;

export default function SiteFooter() {
  return (
    <footer className="border-t-[3px] border-(--site-ink) bg-(--site-ink) text-white">
      <div className={cn(comicWidth, "grid grid-cols-[1fr_auto] items-center gap-y-5 py-8 lg:grid-cols-[auto_1fr_auto] lg:py-11")}>
        <BrandLink className="justify-self-start" />
        <nav aria-label="Navigation de pied de page" className="col-span-2 grid grid-cols-2 gap-x-6 text-sm font-semibold sm:flex sm:flex-wrap sm:gap-x-8 lg:col-span-1 lg:justify-center">
          {links.map(({ label, ...props }) => (
            <Link key={label} {...props} activeOptions={{ exact: true }} className="flex min-h-11 items-center hover:text-(--site-yellow)">{label}</Link>
          ))}
        </nav>
        <a
          href="#haut-de-page" aria-label="Retour en haut"
          className="col-start-2 row-start-1 grid size-11 place-items-center rounded-full border-2 border-current hover:text-(--site-yellow) lg:col-start-3"
        >
          <ArrowUp className="size-5" aria-hidden="true" />
        </a>
      </div>
    </footer>
  );
}
