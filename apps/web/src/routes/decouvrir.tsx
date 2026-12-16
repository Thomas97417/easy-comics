import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Layers3, Trophy } from "lucide-react";
import { useState } from "react";
import { ComicCollectionPage, comicHeadline } from "@/components/comics/comic-layout";
import { CreatorRanking } from "@/components/comics/creators/creator-ranking";
import { DiscoverCatalog } from "@/components/comics/discover/discover-catalog";
import type { CollectionLayout } from "@/components/comics/layout-toggle";
import { creatorRanking, featuredSeries, recentChapters, recentSeries } from "@/lib/comic/route-lists";
import { formatArgs, type FormatFilter, isSeriesSort, parseSeriesTags, seriesListArgs, type SeriesSort } from "@/lib/comic/series-sort";
import { discoverMetadata } from "@/lib/seo/discover";
import { publicHead } from "@/lib/seo/head";
import { cn } from "@/lib/utils";

type DiscoverSearch = { format?: FormatFilter; vue?: "series" | "createurs"; periode?: "global"; tri?: SeriesSort; tags?: string };

export const Route = createFileRoute("/decouvrir")({
  validateSearch: (search: Record<string, unknown>): DiscoverSearch => {
    if (search.vue === "createurs") return search.periode === "global"
      ? { vue: "createurs", periode: "global" } : { vue: "createurs" };
    const format = search.format === "webtoon" || search.format === "planches" ? search.format : undefined;
    if (search.vue !== "series") return format ? { format } : {};
    const tags = parseSeriesTags(search.tags);
    return {
      vue: "series", ...(format && { format }),
      ...(isSeriesSort(search.tri) && search.tri !== "recentes" && { tri: search.tri }),
      ...(tags.length > 0 && { tags: tags.join(",") }),
    };
  },
  loaderDeps: ({ search: { vue, periode, tri, tags, format } }) => ({ vue, periode, tri, format, tags: parseSeriesTags(tags) }),
  loader: async ({ context, deps, preload }) => {
    if (context.unmatchedPath) return;
    if (deps.vue === "createurs") {
      return creatorRanking.loadPublic(context, { period: deps.periode === "global" ? "all" : "week" }, preload);
    }
    const filter = formatArgs(deps.format);
    if (deps.vue !== "series") return recentChapters.loadPublic(context, filter, preload);
    const args = { ...seriesListArgs(deps.tri, deps.tags), ...filter };
    if (!args.sort && !args.tags) return recentSeries.loadPublic(context, args, preload);
    await Promise.all([
      recentSeries.loadPublic(context, args, preload),
      featuredSeries.loadPublic(context, filter, preload),
    ]);
  },
  head: ({ match }) => {
    const page = discoverMetadata(match.search);
    return publicHead(match, {
      ...page, schema: { "@type": "CollectionPage", name: page.title, inLanguage: "fr" },
    });
  },
  component: DiscoverPage,
});

const tabs = [
  { label: "Derniers chapitres", icon: BookOpen, vue: undefined },
  { label: "Séries", icon: Layers3, vue: "series" },
  { label: "Créateurs", icon: Trophy, vue: "createurs" },
] as const;

function DiscoverPage() {
  const { vue, periode, tri, tags, format } = Route.useLoaderDeps();
  const [layout, setLayout] = useState<CollectionLayout>("grid");
  return (
    <ComicCollectionPage className="pt-7 pb-14 sm:pt-11 sm:pb-20">
      <header className="mb-6 flex flex-col gap-5 sm:mb-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className={cn(comicHeadline, "text-[clamp(3rem,6.4vw,5.5rem)] leading-none")}>
            Découvrir<span className="text-brand">.</span>
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-pretty text-muted-foreground sm:text-base">
            {vue === "createurs" ? "Découvrez les créateurs dont les chapitres sont les plus lus sur Trame."
              : "Trouvez votre prochaine lecture parmi les BD et webtoons de la communauté Trame."}
          </p>
        </div>
        <nav aria-label="Explorer le catalogue" className="flex shrink-0 justify-between gap-2 border-b sm:justify-start sm:gap-7">
          {tabs.map(({ label, icon: Icon, vue: tabView }) => (
            <Link
              key={label}
              to="/decouvrir"
              search={tabView === "createurs" ? { vue: tabView, periode }
                : tabView === "series" ? { vue: tabView, format, tri, tags: tags.join(",") || undefined } : { format }}
              activeOptions={{ exact: true, includeSearch: true }}
              className="-mb-px flex min-h-11 items-center gap-1.5 border-b-2 border-transparent px-0.5 text-[13px] font-semibold whitespace-nowrap text-muted-foreground hover:text-foreground aria-[current=page]:border-brand aria-[current=page]:text-primary motion-safe:transition-colors sm:gap-2 sm:text-sm"
            >
              <Icon className="hidden size-4 shrink-0 min-[360px]:block" aria-hidden="true" />
              <span className={!tabView ? "max-[450px]:hidden" : undefined}>{!tabView && format === "webtoon" ? "Derniers épisodes" : label}</span>
              {!tabView && <span className="min-[450px]:hidden">{format === "webtoon" ? "Épisodes" : "Chapitres"}</span>}
            </Link>
          ))}
        </nav>
      </header>
      {vue === "createurs"
        ? <CreatorRanking period={periode === "global" ? "all" : "week"} />
        : <DiscoverCatalog key={format ?? "all"} format={format} series={vue === "series"} sort={tri} tags={tags} layout={layout} onLayoutChange={setLayout} />}
    </ComicCollectionPage>
  );
}
