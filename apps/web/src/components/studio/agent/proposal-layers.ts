import { layerLocations } from "@/lib/comic/layer-stack";
import type { Comic, ComicPage } from "@/lib/comic/model";
import type { EditProtection } from "@/lib/comic/protected-edits";
import type { PendingProposal, ProposalReview } from "./types";

export type LayerChange = "modified" | "new";

export function proposalEditProtection(proposals: PendingProposal[], review?: ProposalReview): EditProtection {
  const protection = new Map<string, Set<string>>();
  function protect(pageId: string, ids: Iterable<string> = []) {
    const targets = protection.get(pageId) ?? new Set<string>();
    for (const id of ids) targets.add(id);
    protection.set(pageId, targets);
  }

  for (const { id, pageIds, modifiedLayers } of proposals) {
    if (id === review?.id) continue;
    for (const id of pageIds) protect(id);
    if (modifiedLayers) protect(modifiedLayers.pageId, modifiedLayers.ids);
  }
  if (review) {
    const existing = new Set(review.base.pages.map(({ id }) => id));
    for (const { id } of review.pages) if (existing.has(id)) protect(id);
    if (review.modifiedLayers.ids.size) protect(review.modifiedLayers.pageId, review.modifiedLayers.ids);
  }
  return protection;
}

export function proposalLayerChanges(
  page: ComicPage,
  comic: Comic,
  review: ProposalReview | undefined,
  proposals: PendingProposal[],
) {
  const changes = new Map<string, LayerChange>();
  const proposed = review?.pages.find(({ id }) => id === page.id);
  const pendingIds = new Set(proposals.flatMap(({ id, modifiedLayers }) =>
    id !== review?.id && modifiedLayers?.pageId === page.id ? modifiedLayers.ids : [],
  ));
  if (!proposed && !pendingIds.size) return changes;

  if (proposed) {
    const original = comic.pages.find(({ id }) => id === page.id);
    const previous = new Map(layerLocations(original?.layers ?? []).map((location) => [location.entry.id, location]));
    for (const { entry, ancestors } of layerLocations(proposed.layers)) {
      const before = previous.get(entry.id);
      if (!before) changes.set(entry.id, "new");
      else if (
        before.entry !== entry ||
        before.ancestors.at(-1)?.id !== ancestors.at(-1)?.id ||
        (review?.modifiedLayers.pageId === page.id && review.modifiedLayers.ids.has(entry.id))
      ) {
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
