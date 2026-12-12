import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUp, Bell, BookOpen, Layers3, LibraryBig, PenLine } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLink } from "./header";
import { buttonVariants } from "./ui/button";
import "./site-footer.css";

const groups = [
  {
    title: "Découvrir",
    links: [
      { label: "Publications", to: "/decouvrir", search: { vue: undefined }, Icon: BookOpen },
      { label: "Séries", to: "/decouvrir", search: { vue: "series" }, Icon: Layers3 },
    ],
  },
  {
    title: "Mon espace",
    links: [
      { label: "Mes créations", to: "/mes-creations", Icon: LibraryBig },
      { label: "Notifications", to: "/notifications", Icon: Bell },
    ],
  },
] as const;

export default function SiteFooter() {
  return (
    <footer className="site-footer border-t bg-background text-foreground">
      <div className="mx-auto w-full max-w-[80rem] px-4 sm:px-8 lg:px-10">
        <div className="grid gap-6 pt-7 pb-3 sm:gap-8 sm:pt-9 sm:pb-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:gap-12">
          <div className="site-footer-brand relative isolate overflow-hidden rounded-[1.4rem] border bg-card">
            <div aria-hidden="true" className="site-footer-art pointer-events-none absolute inset-y-0 right-0 w-[46%] min-w-34 max-w-64">
              <img
                src="/comic/la-sentinelle.webp" alt="" width={534} height={542} loading="lazy" decoding="async"
                className="absolute top-[15%] right-[37%] h-[66%] w-[57%] -rotate-10 rounded-lg border-2 border-[var(--site-ink)] bg-primary p-1 object-cover shadow-[3px_4px_0_var(--site-ink)]"
              />
              <img
                src="/comic/le-messager.webp" alt="" width={534} height={542} loading="lazy" decoding="async"
                className="absolute top-[23%] -right-2 h-[70%] w-[60%] rotate-9 rounded-lg border-2 border-[var(--site-ink)] bg-[#fff0da] p-1 object-cover shadow-[3px_4px_0_var(--site-ink)] sm:right-[6%]"
              />
            </div>
            <div className="flex min-h-48 flex-col items-start justify-between gap-5 p-5 sm:min-h-52 sm:p-6">
              <BrandLink
                className="site-footer-wordmark max-w-32 flex-col items-start gap-2 text-[2.4rem] leading-[0.87] font-black tracking-tight whitespace-normal text-foreground uppercase italic min-[480px]:max-w-none min-[480px]:whitespace-nowrap sm:text-[3.25rem]"
              />
              <Link
                to="/atelier"
                className={cn(
                  buttonVariants(),
                  "h-10 gap-2 rounded-lg px-3 text-xs font-bold focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:text-sm",
                )}
              >
                <PenLine className="size-4" aria-hidden="true" />
                Ouvrir l’atelier
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
          <nav aria-label="Navigation de pied de page" className="grid min-w-0 grid-cols-2 gap-4 sm:gap-7">
            {groups.map(({ title, links }) => (
              <div key={title} className="min-w-0 border-t pt-3 sm:pt-4">
                <h2 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">{title}</h2>
                <ul className="mt-2 space-y-0.5">
                  {links.map(({ label, to, Icon, ...options }) => (
                    <li key={label}>
                      <Link
                        to={to} {...options} activeOptions={{ exact: true, includeSearch: to === "/decouvrir" }}
                        className="flex min-h-11 items-center gap-2 rounded-lg py-1 text-[13px] leading-snug font-semibold transition-colors hover:bg-muted/70 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-muted/70 aria-[current=page]:text-primary sm:gap-2.5 sm:text-sm"
                      >
                        <span className="grid size-7 shrink-0 place-items-center rounded-lg border bg-muted/70 text-primary sm:size-8">
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="flex justify-end pb-2">
          <a
            href="#haut-de-page"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            Retour en haut
            <span className="grid size-7 place-items-center rounded-full border text-primary">
              <ArrowUp className="size-4" aria-hidden="true" />
            </span>
          </a>
        </div>
      </div>
    </footer>
  );
}
