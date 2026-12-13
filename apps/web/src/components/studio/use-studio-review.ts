import { useCallback, useLayoutEffect, useState } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ProposalReview, RegisterReview } from "./agent/types";

export function useStudioReview(editor: ComicEditor) {
  const [registered, setRegistered] = useState<ProposalReview>();
  const [selection, setSelection] = useState<{ reviewId: string; pageId: string }>();
  const register = useCallback<RegisterReview>((review) => {
    setRegistered(review);
    return () => setRegistered((current) => current === review ? undefined : current);
  }, []);

  const review = registered?.base === editor.comic ? registered : undefined;
  const showing = review?.visible ? review : undefined;
  const selectedId = selection && selection.reviewId === showing?.id ? selection.pageId : editor.page.id;
  const pages = editor.comic.pages;
  const page = showing
    ? showing.pages.find(({ id }) => id === selectedId) ??
      (selection?.reviewId === showing.id ? pages.find(({ id }) => id === selectedId) : undefined) ??
      showing.pages[0] ?? editor.page
    : editor.page;
  const realPage = pages.some(({ id }) => id === page.id);

  // Keep the corresponding original selected for comparison as soon as the preview is hidden.
  useLayoutEffect(() => {
    if (showing && realPage && page.id !== editor.page.id) editor.selectPage(page.id);
  }, [showing, realPage, page.id, editor.page.id, editor.selectPage]);

  function selectPage(id: string) {
    if (pages.some((page) => page.id === id)) {
      editor.selectPage(id);
      setSelection(showing && { reviewId: showing.id, pageId: id });
    } else if (review?.pages.some((page) => page.id === id)) {
      setSelection({ reviewId: review.id, pageId: id });
      if (!showing) review.show();
    }
  }

  return { review, showing, page, selectPage, register };
}
