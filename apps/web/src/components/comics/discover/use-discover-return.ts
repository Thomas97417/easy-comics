import { useLocation, useRouter } from "@tanstack/react-router";
import type { MouseEvent } from "react";
import type { DiscoverSearch } from "@/lib/comic/discover-history";

export function useDiscoverReturn(fallback: DiscoverSearch) {
  const router = useRouter();
  const location = useLocation();
  const visit = router.options.context?.discoverHistory?.origin(location);
  if (!visit || (fallback.vue === "series" && visit.search.vue !== "series")) return { search: fallback };

  return {
    search: visit.search,
    onClick(event: MouseEvent<HTMLAnchorElement>) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      router.history.go(visit.index - location.state.__TSR_index);
    },
  };
}
