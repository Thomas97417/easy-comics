import { useLocation, useRouter } from "@tanstack/react-router";
import type { MouseEvent } from "react";
import type { DiscoverSearch } from "@/lib/comic/discover-history";

function useCatalogLinks(fallback: DiscoverSearch) {
  const router = useRouter();
  const location = useLocation();
  const visit = router.options.context?.discoverHistory?.origin(location);

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!visit || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    router.history.go(visit.index - location.state.__TSR_index);
  }
  return {
    discover: visit && "search" in visit && (fallback.vue !== "series" || visit.search.vue === "series")
      ? { search: visit.search, onClick } : { search: fallback },
    library: visit && "library" in visit ? { to: "/bibliotheque" as const, search: visit.library, onClick } : undefined,
  };
}

export function useDiscoverReturn(fallback: DiscoverSearch) {
  return useCatalogLinks(fallback).discover;
}

export function useReadingReturn(fallback: DiscoverSearch) {
  const { library, discover } = useCatalogLinks(fallback);
  return library ?? { to: "/decouvrir" as const, ...discover };
}
