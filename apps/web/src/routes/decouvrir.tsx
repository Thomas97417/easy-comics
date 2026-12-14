import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Layers3 } from "lucide-react";
import { useState } from "react";
import { ComicCollectionPage, comicHeadline } from "@/components/comics/comic-layout";
import { DiscoverCatalog } from "@/components/comics/discover/discover-catalog";
import type { CollectionLayout } from "@/components/comics/layout-toggle";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/decouvrir")({
  validateSearch: (search: Record<string, unknown>): { vue?: "series" } =>
    search.vue === "series" ? { vue: "series" } : {},
  head: () => ({ meta: [{ title: "Découvrir — Trame" }] }),
  component: DiscoverPage,
});

const tabs = [
  { label: "Derniers chapitres", icon: BookOpen, vue: undefined },
  { label: "Séries", icon: Layers3, vue: "series" },
] as const;

function DiscoverPage() {
  const { vue } = Route.useSearch();
  const [layout, setLayout] = useState<CollectionLayout>("grid");
  return (
    <ComicCollectionPage className="pt-7 pb-14 sm:pt-11 sm:pb-20">
      <header className="mb-6 flex flex-col gap-5 sm:mb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className={cn(comicHeadline, "text-[clamp(3rem,6.4vw,5.5rem)] leading-none")}>
            Découvrir<span className="text-brand">.</span>
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-pretty text-muted-foreground sm:text-base">
            Trouvez votre prochaine lecture parmi les BD de la communauté Trame.
          </p>
        </div>
        <nav aria-label="Explorer le catalogue" className="flex shrink-0 gap-1 rounded-xl border bg-card p-1 sm:w-fit">
          {tabs.map(({ label, icon: Icon, vue: tabView }) => (
            <Link
              key={label}
              to="/decouvrir"
              search={{ vue: tabView }}
              activeOptions={{ exact: true }}
              className={cn(
                "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold sm:px-5",
                vue === tabView ? "bg-brand text-brand-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-[17px] shrink-0" aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
      </header>
      <DiscoverCatalog series={vue === "series"} layout={layout} onLayoutChange={setLayout} />
    </ComicCollectionPage>
  );
}
