import { useContext, useLayoutEffect, useRef, type ContextType } from "react";
import { useMutation } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { applyBoard } from "@my-better-t-app/backend/agent/story-edits";
import type { Scope, StoryPlan } from "@/lib/comic/story/plan";
import { StoryStudio } from "../script/story-studio";
import type { Turn } from "./types";

export type StoryGroup = NonNullable<Turn["storyProposals"]>[number];
type Author = NonNullable<ContextType<typeof StoryStudio>>;
type Options = {
  draftKey: string;
  busy: boolean;
  archived?: boolean;
  storyEnabled?: boolean;
  run: (action: () => Promise<unknown>) => void;
};

async function preparePlans(author: Author, groups: StoryGroup[]) {
  const { comic, chapter, series } = author;
  const plans: Partial<Record<Scope, StoryPlan>> = {};
  // Vérifier le chapitre avec les repères de la série telle qu'elle sera après le lot.
  for (const scope of ["series", "chapter"] as const) {
    const proposal = groups.find(group => group.proposal.scope === scope)?.proposal;
    if (!proposal || proposal.scope === "references") continue;
    const source = scope === "chapter" ? chapter : series.plan;
    const next = await applyBoard(source, proposal, {
      pages: comic.pages, series: plans.series ?? series.plan, chapterNumber: series.chapter,
    });
    if (next !== source) plans[scope] = next;
  }
  return plans;
}

export type StoryReview = ReturnType<typeof useStoryReview>;

export function useStoryReview({ draftKey, archived, storyEnabled, busy, run }: Options) {
  const author = useContext(StoryStudio);
  const latest = useRef(author);
  useLayoutEffect(() => {
    latest.current = author;
    return () => { latest.current = null; };
  }, [author]);
  const decide = useMutation(api.agent.storyReview.decide);

  function issue({ proposal: { scope }, seriesId }: StoryGroup) {
    if (archived) return "Restaure cette conversation pour faire ton choix.";
    if (author?.series.loading || (seriesId && !author?.series.shared)) return "En attente de la série…";
    if (!author || author.series.seriesId !== seriesId) return "Cette proposition concerne une autre série.";
    if (scope !== "references" && storyEnabled === false) return "Réactive la trame dans Références.";
    if (scope === "series" && (author.series.conflict || author.series.error))
      return "Vérifie la synchronisation dans Série.";
  }

  function unchanged(snapshot: Author) {
    const now = latest.current;
    return now?.comic === snapshot.comic && now.series.plan === snapshot.series.plan &&
      now.series.seriesId === snapshot.series.seriesId && now.series.chapter === snapshot.series.chapter;
  }

  function choose(turn: Turn, groups: StoryGroup[], apply: boolean) {
    run(async () => {
      const scopes = groups.map(group => group.proposal.scope);
      const scope = scopes.length === 1 ? scopes[0] : scopes;
      if (!apply) return decide({ id: turn._id, draftKey, scope, apply });
      if (!author) throw new Error("Éditeur de trame indisponible.");
      for (const group of groups) {
        const problem = issue(group);
        if (problem) throw new Error(problem);
        const { proposal } = group;
        if (proposal.scope === "references" && proposal.cards.some(c => c.kind === "story") && author.guideDraft.getSnapshot())
          throw new Error("Enregistre ou annule les modifications en cours dans Histoire et univers.");
      }
      const plans = await preparePlans(author, groups);
      if (!unchanged(author)) throw new Error("Le projet a changé pendant la vérification. Réessaie.");
      // Un refus de fiche ne doit laisser aucune carte dans le projet.
      await decide({ id: turn._id, draftKey, scope, apply });
      if (!plans.chapter && !plans.series) return;
      const now = latest.current;
      if (!now || now.series.seriesId !== author.series.seriesId)
        throw new Error("Projet fermé ou changé. Vérifie les cartes dans la conversation.");
      const ready = unchanged(author) ? plans : await preparePlans(now, groups);
      if (!unchanged(now)) throw new Error("Le projet a changé pendant la validation. Vérifie les cartes dans Trame.");
      now.applyPlans(ready);
    });
  }

  return { author, busy, archived, choose, issue };
}
