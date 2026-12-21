import { useRouter } from "@tanstack/react-router";
import { createContext, useLayoutEffect, useMemo, useState } from "react";
import { restoreDiscoverPosition, type DiscoverSearch, type DiscoverVisit } from "@/lib/comic/discover-history";
import type { CollectionLayout } from "../layout-toggle";

export const DiscoverVisitContext = createContext<DiscoverVisit | null>(null);

export function useDiscoverVisit(search: DiscoverSearch) {
  const router = useRouter();
  const { discoverHistory } = router.options.context;
  const { visit, location } = useMemo(() => {
    const location = router.state.location;
    const visit: DiscoverVisit = discoverHistory.find(location) ?? {
      search, index: location.state.__TSR_index, lists: new Map(), readers: new Set(),
    };
    return { visit, location };
  }, [router, discoverHistory, search]);

  const [state, setState] = useState({ visit, layout: visit.layout ?? "grid" });
  const layout = state.visit === visit ? state.layout : visit.layout ?? state.layout;
  if (state.visit !== visit) setState({ visit, layout });

  useLayoutEffect(() => {
    visit.layout = layout;
  }, [visit, layout]);

  useLayoutEffect(() => {
    discoverHistory.remember(location, visit);
    const saved = visit.position;
    if (!saved) return;
    // Laisser la grille mesurer ses colonnes et le routeur terminer son défilement.
    const frame = requestAnimationFrame(() => restoreDiscoverPosition(saved));
    return () => cancelAnimationFrame(frame);
  }, [discoverHistory, visit, location]);

  return { visit, layout, setLayout: (layout: CollectionLayout) => setState({ visit, layout }) };
}
