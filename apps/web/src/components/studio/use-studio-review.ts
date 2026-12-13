import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { listPendingPages, pendingProposals } from "./agent/pending-pages";
import { proposalLayerChanges } from "./agent/proposal-layers";
import type { PendingPages, PendingProposal, ProposalReview, RegisterReview, Turn } from "./agent/types";
import type { useAgentConversations } from "./agent/use-agent-conversations";

type AgentConversations = Pick<ReturnType<typeof useAgentConversations>, "conversations" | "openConversation" | "selected">;

export function useStudioReview(editor: ComicEditor, agent?: AgentConversations) {
  const [registered, setRegistered] = useState<ProposalReview>();
  const [selection, setSelection] = useState<{ reviewId: Turn["_id"]; pageId: string }>();
  const [opening, setOpening] = useState<Turn["_id"]>();
  const register = useCallback<RegisterReview>((review) => {
    setRegistered(review);
    return () => setRegistered((current) => current === review ? undefined : current);
  }, []);

  const review = registered?.base === editor.comic ? registered : undefined;
  const showing = review?.visible ? review : undefined;
  const conversations = agent?.conversations;
  const pending = useMemo(() => pendingProposals(conversations), [conversations]);
  const { modified, added } = useMemo(() => listPendingPages(pending, review), [pending, review]);
  const pendingPages: PendingPages = { modified, added: [...added.values()].map(({ page }) => page) };
  const requested = pending.find(({ id, conversationKey }) => id === opening && conversationKey === agent?.selected);
  const selectedId = showing && selection?.reviewId === showing.id
    ? showing.pageIds.get(selection.pageId) ?? selection.pageId
    : editor.page.id;
  const pages = editor.comic.pages;
  const page = showing
    ? showing.pages.find(({ id }) => id === selectedId) ??
      (selection?.reviewId === showing.id ? pages.find(({ id }) => id === selectedId) : undefined) ??
      showing.pages[0] ?? editor.page
    : editor.page;
  const realPage = pages.some(({ id }) => id === page.id);
  const layerChanges = useMemo(
    () => proposalLayerChanges(page, editor.comic, review, pending),
    [page, editor.comic, review, pending],
  );

  // Keep the corresponding original selected for comparison as soon as the preview is hidden.
  useLayoutEffect(() => {
    if (showing && realPage && page.id !== editor.page.id) editor.selectPage(page.id);
  }, [showing, realPage, page.id, editor.page.id, editor.selectPage]);

  useLayoutEffect(() => {
    if (!opening) return;
    if (!requested) setOpening(undefined);
    else if (review?.id === opening) {
      setOpening(undefined);
      if (!review.visible) review.show();
    }
  }, [opening, requested, review]);

  function openPending(proposal: PendingProposal) {
    setOpening(proposal.id);
    agent?.openConversation(proposal.conversationKey);
  }

  function selectPage(id: string) {
    if (pages.some((page) => page.id === id)) {
      editor.selectPage(id);
      setSelection(showing && { reviewId: showing.id, pageId: id });
    } else if (review?.pages.some((page) => page.id === id)) {
      setSelection({ reviewId: review.id, pageId: id });
      if (!showing) review.show();
    } else {
      const entry = added.get(id);
      if (entry) {
        setSelection({ reviewId: entry.proposal.id, pageId: entry.planPageId });
        openPending(entry.proposal);
      }
    }
  }

  const selectedProposal = pending.find(({ conversationKey }) => conversationKey === agent?.selected);
  const pageProposals = pending.filter(({ pageIds }) => pageIds.includes(editor.page.id));
  const target = pageProposals.find((proposal) => proposal === selectedProposal) ??
    pageProposals[0] ?? (review ? undefined : selectedProposal ?? pending[0]);
  const showReview = target && target.id !== review?.id ? () => {
    setSelection(undefined);
    openPending(target);
  } : review?.show;

  return { review, showing, page, pendingPages, layerChanges, showReview, selectPage, register };
}
