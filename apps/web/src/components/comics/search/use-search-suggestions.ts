import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useQuery_experimental as useQuery } from "convex/react";
import { useEffect, useState } from "react";
import type { CatalogSearch } from "@/lib/comic/catalog-search";
import { seriesFilterArgs } from "@/lib/comic/series-sort";
import { useSeriesTagCounts } from "../series/use-series-tag-counts";
import { searchGroups } from "./search-results";

export function useSearchSuggestions(active: boolean, draft: CatalogSearch, selection: CatalogSearch) {
  const { text, pending, error } = draft;
  const [debounced, setDebounced] = useState("");
  const filters = selection.ready ? seriesFilterArgs([...selection.tags.values()], undefined, selection.criteria) : undefined;
  const counts = useSeriesTagCounts(active, filters);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(text), 200);
    return () => clearTimeout(timer);
  }, [text]);

  // Seul le texte libre sert à chercher des titres, des chapitres et des créateurs.
  const result = useQuery({
    query: api.comicSearch.suggestions,
    args: active && text && text === debounced ? { text } : "skip",
  });
  const data = result.status === "success" ? result.data : undefined;
  const [previous, setPrevious] = useState(data);
  const suggestions = active && text && result.status === "pending" ? previous : data;
  if (suggestions !== previous) setPrevious(suggestions);

  const status = text && result.status !== "success" ? result.status : counts ? "success" : "pending";
  const available = new Map(counts);
  for (const tag of draft.tags.keys()) available.delete(tag);
  const groups = !active || error || (pending && !pending.endsWith("tag")) ? [] :
    searchGroups(draft, available, suggestions, status === "pending", !!filters);
  return { groups, status } as const;
}
