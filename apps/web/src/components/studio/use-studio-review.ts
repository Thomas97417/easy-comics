import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import { useComicDraftEditor } from "@/hooks/use-comic-editor";
import type { ComicProject } from "@/hooks/use-comic-project";
import { listPendingPages, pendingProposals } from "./agent/pending-pages";
import { proposalEditProtection, proposalLayerChanges } from "./agent/proposal-layers";
import type { PendingPages, PendingProposal, ProposalReview, RegisterReview, Turn } from "./agent/types";
import type { useAgentConversations } from "./agent/use-agent-conversations";

type AgentConversations = Pick<ReturnType<typeof useAgentConversations>, "conversations" | "openConversation" | "selected">;

export function useStudioReview(project: ComicProject, agent?: AgentConversations) {
  const { comic, draftKey } = project;
  const [registered, setRegistered] = useState<{ draftKey: string; review: ProposalReview }>();
  const [selection, setSelection] = useState<{ reviewId: Turn["_id"]; pageId?: string; anchorPageId?: string }>();
  const [opening, setOpening] = useState<Turn["_id"]>();
  const register = useCallback<RegisterReview>((review) => {
    const entry = { draftKey, review };
    setRegistered(entry);
    return () => setRegistered((current) => current === entry ? undefined : current);
  }, [draftKey]);

  const review = registered?.draftKey === draftKey ? registered.review : undefined;
  const showing = review?.visible ? review : undefined;
  const conversations = agent?.conversations;
  const pending = useMemo(() => pendingProposals(conversations), [conversations]);
  const protection = useMemo(() => proposalEditProtection(pending, review), [pending, review]);
  const editor = useComicDraftEditor(project, protection);
  const { modified, added } = useMemo(() => listPendingPages(pending, review), [pending, review]);
  const pendingPages: PendingPages = { modified, added: [...added.values()].map(({ page }) => page) };
  const requested = pending.find(({ id, conversationKey }) => id === opening && conversationKey === agent?.selected);
  const choice = selection?.reviewId === showing?.id ? selection : undefined;
  const requestedPageId = choice?.anchorPageId === editor.page.id ? choice.pageId : undefined;
  const selectedId = requestedPageId ? showing?.pageIds.get(requestedPageId) ?? requestedPageId : editor.page.id;
  const pages = comic.pages;
  const page = showing
    ? showing.pages.find(({ id }) => id === selectedId) ?? (choice ? editor.page : showing.pages[0]) ?? editor.page
    : editor.page;
  const realPage = pages.some(({ id }) => id === page.id);
  const layerChanges = useMemo(
    () => proposalLayerChanges(page, comic, review, pending),
    [page, comic, review, pending],
  );

  // Don't let the previous preview overwrite a page selected in another conversation.
  useLayoutEffect(() => {
    if (!showing || !realPage || (opening && opening !== showing.id)) return;
    if (!choice) setSelection({ reviewId: showing.id });
    if (page.id !== editor.page.id) editor.selectPage(page.id);
  }, [showing, realPage, opening, choice, page.id, editor.page.id, editor.selectPage]);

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

  function locate(pageId: string, layerIds: string[], reviewId?: Turn["_id"]) {
    const proposal = reviewId && review?.id === reviewId ? review : undefined;
    if (reviewId && !proposal) return;
    const existing = pages.some(p => p.id === pageId);
    if (proposal) {
      if (!proposal.pages.some(p => p.id === pageId)) return;
      // Pin the preview before the mobile sidebar closes and becomes invisible.
      proposal.show();
    } else {
      if (!existing) return;
      showing?.hide();
    }
    setOpening(undefined);
    // The previous review stays registered until its hide action commits.
    // Keep an explicit page choice so it cannot jump back to its first page.
    setSelection(proposal
      ? { reviewId: proposal.id, pageId, anchorPageId: existing ? pageId : editor.page.id }
      : showing && { reviewId: showing.id });
    if (existing) {
      editor.selectPage(pageId);
      editor.selectEntries(layerIds, pageId);
    }
  }

  function selectPage(id: string) {
    if (pages.some((page) => page.id === id)) {
      editor.selectPage(id);
      setSelection(showing && { reviewId: showing.id });
    } else if (review?.pages.some((page) => page.id === id)) {
      setSelection({ reviewId: review.id, pageId: id, anchorPageId: editor.page.id });
      if (!showing) review.show();
    } else {
      const entry = added.get(id);
      if (entry) {
        setSelection({ reviewId: entry.proposal.id, pageId: entry.planPageId, anchorPageId: editor.page.id });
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

  return { editor, review, showing, page, pendingPages, layerChanges, showReview, selectPage, locate, register, readOnly: !realPage };
}
