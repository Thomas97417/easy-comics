import { convexQuery } from "@convex-dev/react-query";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { usePrefetchQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Suspense } from "react";
import { comicGrid, PublicationCard, SeriesCard, seriesGrid } from "@/components/comics/comic-cards";
import { comicWidth } from "@/components/comics/comic-layout";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function PicksTitle({ series = false }: { series?: boolean }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3 sm:mb-6">
      <h2
        id={series ? "series-title" : "publications-title"}
        className="comic-type section-title text-[clamp(1.35rem,5.75vw,2.4rem)]"
      >
        {series ? "Séries du moment" : "Dernières publications"}
      </h2>
      <Link
        to="/decouvrir" search={{ vue: series ? "series" : undefined }}
        aria-label={series ? "Voir toutes les séries" : "Voir toutes les publications"}
        className="group flex min-h-11 min-w-11 shrink-0 items-center justify-end gap-2 text-xs font-semibold hover:text-primary sm:gap-3 sm:text-sm"
      >
        <span className="hidden min-[380px]:inline sm:hidden">Tout voir</span>
        <span className="hidden sm:inline">{series ? "Toutes les séries" : "Toutes les publications"}</span>
        <ArrowRight className="size-5 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" aria-hidden="true" />
      </Link>
    </div>
  );
}

const recentSeries = convexQuery(api.comicSeries.list, { paginationOpts: { cursor: null, numItems: 12 } });
const recentPublications = convexQuery(api.comicPublications.list, { paginationOpts: { cursor: null, numItems: 4 } });

export function ReadingPicks() {
  usePrefetchQuery(recentPublications);
  return (
    <Suspense fallback={
      <div role="status" aria-label="Chargement des séries et publications" className={cn(comicWidth, "py-8 sm:pt-11")}>
        <PicksTitle series />
        <div className={cn(seriesGrid, "landing-series")}>
          {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="aspect-[3/4] rounded-md" />)}
        </div>
      </div>
    }>
      <CatalogPicks />
    </Suspense>
  );
}

function CatalogPicks() {
  const { data: recent } = useSuspenseQuery(recentSeries);
  const { data: latest } = useSuspenseQuery(recentPublications);
  // À égalité de mentions J’aime, conserver l’ordre de parution du dernier chapitre.
  const series = [...recent.page].sort((a, b) => b.likeCount - a.likeCount).slice(0, 5);
  const publications = latest.page;
  if (!publications.length && !series.length) return null;

  return (
    <div className={cn(comicWidth, "space-y-10 py-8 sm:space-y-14 sm:pt-11 sm:pb-16")}>
      {series.length > 0 && (
        <section aria-labelledby="series-title">
          <PicksTitle series />
          <div className={cn(seriesGrid, "landing-series")}>
            {series.map((item) => <SeriesCard key={item._id} series={item} />)}
          </div>
        </section>
      )}
      {publications.length > 0 && (
        <section aria-labelledby="publications-title">
          <PicksTitle />
          <div className={cn(comicGrid, "md:grid-cols-4")}>
            {publications.map((item) => <PublicationCard key={item._id} publication={item} />)}
          </div>
        </section>
      )}
    </div>
  );
}
