import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Section = { id: string; title: string };

export function LegalContents({ sections }: { sections: Section[] }) {
  const [expanded, setExpanded] = useState(false);
  const [current, setCurrent] = useState(sections[0].id);

  useEffect(() => {
    const headings = sections.map(({ id }) => document.getElementById(id)).filter((heading) => heading !== null).reverse();
    function updateCurrent() {
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
      // Plusieurs titres peuvent partager la même position de défilement en bas de page.
      const active = atEnd
        ? headings.find((heading) => heading.matches(":target") && heading.getBoundingClientRect().top >= 0) ?? headings[0]
        : headings.find((heading) => heading.getBoundingClientRect().top <= 80);
      setCurrent(active?.id ?? sections[0].id);
    }

    updateCurrent();
    window.addEventListener("hashchange", updateCurrent);
    window.addEventListener("scroll", updateCurrent, { passive: true });
    window.addEventListener("resize", updateCurrent);
    return () => {
      window.removeEventListener("hashchange", updateCurrent);
      window.removeEventListener("scroll", updateCurrent);
      window.removeEventListener("resize", updateCurrent);
    };
  }, [sections]);

  return (
    <nav aria-label="Sommaire" className="border-b lg:sticky lg:top-8 lg:border-0">
      <div className="mb-5 hidden lg:block">
        <p className="comic-type section-title text-[1.375rem]">Sommaire</p>
      </div>
      <Button
        type="button" variant="ghost" aria-expanded={expanded} aria-controls="legal-contents"
        className="-mx-2 h-14 w-[calc(100%+1rem)] justify-between rounded-md px-2 text-sm font-semibold lg:hidden"
        onClick={() => setExpanded(!expanded)}
      >
        Sommaire <ChevronDown aria-hidden="true" className={cn("size-4", expanded && "rotate-180")} />
      </Button>
      <ol id="legal-contents" className={cn("mb-5 border-l-2 lg:mb-0 lg:block", !expanded && "hidden")}>
        {sections.map(({ id, title }) => (
          <li key={id}>
            <a
              href={`#${id}`} aria-current={current === id ? "location" : undefined}
              onClick={() => setExpanded(false)}
              className="-ml-0.5 flex min-h-11 items-center border-l-2 border-transparent py-2 pl-4 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=location]:border-brand aria-[current=location]:font-semibold aria-[current=location]:text-foreground"
            >
              {title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
