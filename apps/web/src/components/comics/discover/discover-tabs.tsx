import { Link } from "@tanstack/react-router";

const tabs = [
  { label: "Derniers chapitres", vue: undefined },
  { label: "Séries", vue: "series" },
  { label: "Créateurs", vue: "createurs" },
] as const;

export function DiscoverTabs() {
  return (
    <nav
      aria-label="Explorer le catalogue"
      className="flex items-center gap-[0.6em] text-[min(5.1vw,1.75rem)] max-md:w-full max-md:justify-between max-[25rem]:text-[6.25vw] md:text-[clamp(1.375rem,5vw-2rem,2.5rem)]"
    >
      {tabs.map(({ label, vue }) => (
        <Link
          key={label}
          from="/decouvrir"
          to="/decouvrir"
          search={({ format, tri, tags, periode }) => vue === "createurs" ? { vue, periode }
            : vue === "series" ? { vue, format, tri, tags } : { format }}
          activeOptions={{ exact: true, includeSearch: true }}
          resetScroll={vue === "createurs"}
          className="comic-type section-title min-h-11 whitespace-nowrap text-muted-foreground before:opacity-40 before:grayscale hover:text-foreground aria-[current=page]:text-foreground aria-[current=page]:before:opacity-100 aria-[current=page]:before:grayscale-0 motion-safe:transition-colors"
        >
          <span className={!vue ? "max-[25rem]:hidden" : undefined}>{label}</span>
          {!vue && <span className="min-[25rem]:hidden">Chapitres</span>}
        </Link>
      ))}
    </nav>
  );
}
