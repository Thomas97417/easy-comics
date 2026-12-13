import { layerLocations } from "@/lib/comic/layer-stack";
import type { Comic, ComicPage } from "@/lib/comic/model";
import type { PendingProposal, ProposalReview } from "./types";

export type LayerChange = "modified" | "new";

export function proposalLayerChanges(
  page: ComicPage,
  comic: Comic,
  review: ProposalReview | undefined,
  proposals: PendingProposal[],
) {
  const changes = new Map<string, LayerChange>();
  const proposed = review?.pages.find(({ id }) => id === page.id);
  const pendingIds = new Set(proposals.flatMap(({ modifiedLayers }) =>
    modifiedLayers?.pageId === page.id ? modifiedLayers.ids : [],
  ));
  if (!proposed && !pendingIds.size) return changes;

  if (proposed) {
    const original = comic.pages.find(({ id }) => id === page.id);
    const previous = new Map(layerLocations(original?.layers ?? []).map((location) => [location.entry.id, location]));
    for (const { entry, ancestors } of layerLocations(proposed.layers)) {
      const before = previous.get(entry.id);
      if (!before) changes.set(entry.id, "new");
      else if (before.entry !== entry || before.ancestors.at(-1)?.id !== ancestors.at(-1)?.id) {
        changes.set(entry.id, "modified");
      }
    }
  }

  for (const { entry, ancestors } of layerLocations(page.layers)) {
    if (pendingIds.has(entry.id) && !changes.has(entry.id)) changes.set(entry.id, "modified");
    if (!changes.has(entry.id)) continue;
    for (const group of ancestors) {
      if (!changes.has(group.id)) changes.set(group.id, "modified");
    }
  }
  return changes;
}
