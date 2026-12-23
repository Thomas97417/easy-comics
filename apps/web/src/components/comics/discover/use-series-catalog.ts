import { filterSeries, hasSeriesCriteria, type SeriesCriteria } from "@my-better-t-app/backend/series-tags";
import { useContext, useEffect, useLayoutEffect, useState } from "react";
import { useRouteList } from "@/hooks/use-route-list";
import { featuredSeries, recentSeries } from "@/lib/comic/route-lists";
import { type FormatFilter, seriesCatalogArgs, type SeriesSort, type TagFilter } from "@/lib/comic/series-sort";
import { useCatalogHighlights } from "./use-catalog-highlights";
import { DiscoverVisitContext } from "./use-discover-visit";

export function useSeriesCatalog(enabled: boolean, sort: SeriesSort, tags: TagFilter[] = [], format?: FormatFilter, criteria: SeriesCriteria = {}) {
  const args = seriesCatalogArgs(sort, tags, format, criteria);
  const restricted = hasSeriesCriteria(criteria);
  // Garder l'abonnement public quand la première page contient déjà tout le catalogue.
  // Un lien filtré reste ciblé et une nouvelle publication peut rétablir la pagination.
  const visit = useContext(DiscoverVisitContext);
  const [keepFullCatalog, setKeepFullCatalog] = useState(visit?.fullCatalog ?? false);
  const unfiltered = enabled && sort === "recentes" && (keepFullCatalog || (!tags.length && !format && !restricted));
  const filters = unfiltered ? {} : args.catalog;
  const page = useRouteList(recentSeries, enabled ? filters : "skip");
  const complete = unfiltered && page.status === "Exhausted" && page.results.length <= recentSeries.numItems;
  if (keepFullCatalog !== complete) setKeepFullCatalog(complete);
  useLayoutEffect(() => {
    // Au retour du lecteur, les cartes en cache sont celles de la liste sans filtre.
    if (visit) visit.fullCatalog = complete;
  }, [visit, complete]);

  const catalog = unfiltered ? { ...page, results: filterSeries(page.results, args.catalog) } : page;
  const latest = useRouteList(featuredSeries, enabled && !complete && args.featured ? args.featured : "skip");
  const source = !args.featured ? catalog : complete
    ? { ...page, results: filterSeries(page.results, args.featured) }
    : latest;
  const { status, results, loadMore } = latest;
  // La limite de lectures peut couper une page avant la première nouveauté autorisée.
  const incomplete = (restricted || !!args.featured?.excludedTags) && status === "CanLoadMore" && results.length < featuredSeries.numItems;
  useEffect(() => {
    if (incomplete) loadMore();
  }, [incomplete, loadMore]);
  const highlights = useCatalogHighlights(enabled ? source : null, format, args.catalog.excludedTags, criteria);
  return { ...catalog, ...highlights, tagSource: { filters, criteria, results: page.results, status: page.status } };
}
