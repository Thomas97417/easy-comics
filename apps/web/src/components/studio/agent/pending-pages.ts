import type { ComicPage } from "@/lib/comic/model";
import type { ConversationSummary, PendingProposal, ProposalReview } from "./types";

export function pendingProposals(conversations: ConversationSummary[] | undefined): PendingProposal[] {
  return (conversations ?? [])
    .flatMap(({ proposal, conversationKey }) => proposal ? [{ ...proposal, conversationKey }] : [])
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function listPendingPages(proposals: PendingProposal[], review?: ProposalReview) {
  const modified = new Set(proposals.flatMap(({ id, pageIds }) => id === review?.id
    ? pageIds.filter((pageId) => review.pageIds.has(pageId))
    : pageIds));
  const added = new Map<string, { page: ComicPage; proposal: PendingProposal; planPageId: string }>();
  for (const proposal of proposals) {
    if (proposal.id === review?.id) continue;
    for (const { id, ...format } of proposal.newPages) {
      const key = `${proposal.id}:${id}`;
      added.set(key, {
        page: { ...format, id: key, layers: [], background: "#ffffff" },
        proposal,
        planPageId: id,
      });
    }
  }
  return { modified, added };
}
