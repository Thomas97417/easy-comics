import { useEffect } from "react";
import { ArrowUpRight, BookPlus } from "lucide-react";
import type { ChapterDestination } from "@my-better-t-app/backend/agent/story-edits";
import { Choice } from "../script/board/choices";
import { choiceKey } from "@/lib/comic/story/chapter-target";
import type { StoryReview } from "./use-story-review";

export function useTargetPages(target: ChapterDestination | undefined, review: StoryReview) {
  const author = review.author;
  const lists = author?.chapterLists;
  const published = author?.series.series?.chapterCount ?? 0;
  const page = target && (target.number <= published ? lists?.chapters : lists?.drafts);
  useEffect(() => {
    if (page?.status === "CanLoadMore") page.loadMore();
  }, [page]);
}

export function ChapterProposal({ target, review, changes }: {
  target: ChapterDestination; review: StoryReview; changes: boolean;
}) {
  const author = review.author;
  const route = review.route(target);
  if (!route) return null;
  const { create, choices, choice } = route;
  const Icon = create ? BookPlus : ArrowUpRight;
  return (
    <div className="space-y-1.5">
      {choices && choices.length > 1 && (
        <Choice label={"Brouillon du chapitre " + target.number} value={choice ? choiceKey(choice) : ""}
          options={choices.map((item, index) => ({
            id: choiceKey(item), name: (index + 1) + " · " + item.title,
          }))} onChange={value => review.select(target, value)} />
      )}
      {choice && <>
        <p className="flex items-start gap-1.5 font-medium">
          <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>{create ? "Créer un brouillon local" : "Ouvrir"} · {choice.title}</span>
        </p>
        <p className="text-muted-foreground">
          {create ? (author?.series.seriesId ? "Ce brouillon restera privé dans la série." :
            "Projet indépendant sur cet appareil, avec une copie de la trame de série.")
            : changes ? "Les ajouts complètent la trame existante sans remplacer son contenu." : "Aucune carte ne sera modifiée."}
        </p>
      </>}
    </div>
  );
}
