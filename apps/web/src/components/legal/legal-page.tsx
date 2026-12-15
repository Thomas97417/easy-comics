import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays } from "lucide-react";
import type { ReactNode } from "react";
import { comicHeadline } from "@/components/comics/comic-layout";
import { formatComicDate } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { LegalContents } from "./legal-contents";

type LegalSection = {
  id: string;
  title: string;
  content: ReactNode;
};

type LegalPageProps = {
  title: string;
  updated: string;
  sections: LegalSection[];
  related: { to: "/terms" | "/policy"; label: string };
};

export function ContactLink() {
  return <a href="mailto:contact@trame.com">contact@trame.com</a>;
}

export function LegalPage({ title, updated, sections, related }: LegalPageProps) {
  return (
    <main className="print-panel">
      <div className="mx-auto max-w-[50rem] px-5 pb-12 sm:px-8 sm:pb-20 lg:max-w-[70rem]">
        <header className="border-b py-8 sm:py-12">
          <h1 className={cn(comicHeadline, "text-[clamp(2.5rem,11vw,3.5rem)] text-balance sm:text-[clamp(3rem,6.25vw,4.25rem)]")}>
            {title}<span aria-hidden="true" className="text-brand">.</span>
          </h1>
          <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground max-[360px]:text-xs">
            <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
            <span>Dernière mise à jour le <time dateTime={updated}>{formatComicDate(Date.parse(updated))}</time></span>
          </p>
        </header>

        <div className="grid items-start gap-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-16 lg:pt-11 xl:gap-24">
          <LegalContents sections={sections} />
          <div className="min-w-0 divide-y">
            {sections.map(({ id, title, content }, index) => (
              <section key={id} aria-labelledby={id} className="py-8 first:pt-0 sm:py-9">
                <h2 id={id} tabIndex={-1} className="flex scroll-mt-8 items-baseline gap-3 text-xl font-bold tracking-tight sm:text-2xl">
                  <span aria-hidden="true" className="comic-type text-brand">{String(index + 1).padStart(2, "0")}</span>
                  {title}
                </h2>
                <div className="mt-3 space-y-3 leading-7 text-pretty text-foreground/80 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:decoration-primary/40 [&_a]:underline-offset-4 [&_a:hover]:decoration-primary">
                  {content}
                </div>
              </section>
            ))}
            <Link to={related.to} className="inline-flex min-h-11 items-center gap-2 pt-6 font-semibold hover:text-primary">
              {related.label} <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
