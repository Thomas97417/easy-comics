import { useContext, useLayoutEffect, useRef, useState, type ContextType } from "react";
import { useMutation } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { applyBoard, type ChapterDestination } from "@my-better-t-app/backend/agent/story-edits";
import { emptyPlan, type Scope, type StoryPlan } from "@/lib/comic/story/plan";
import { choiceKey } from "@/lib/comic/story/chapter-target";
import { sameMembers, seriesDrafts } from "@/lib/comic/story/series-drafts";
import { toast } from "@/components/ui/toast";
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

async function preparePlans(author: Author, groups: StoryGroup[], choices: Record<string, string>) {
  const { comic, chapter, series } = author;
  const plans: Partial<Record<Scope, StoryPlan>> = {};
  let open: (() => Promise<void>) | undefined;
  let chapterTarget: { key: string; choice: string } | undefined;
  let destination: ChapterDestination | undefined;
  // Vérifier le chapitre avec les repères de la série telle qu'elle sera après le lot.
  for (const scope of ["series", "chapter"] as const) {
    const proposal = groups.find(group => group.proposal.scope === scope)?.proposal;
    if (!proposal || proposal.scope !== "series" && proposal.scope !== "chapter") continue;
    const target = proposal.destination;
    if (target) {
      destination = target;
      const story = plans.series ?? series.plan;
      const addition = await applyBoard(emptyPlan, proposal, { pages: [], series: story, chapterNumber: target.number });
      const prepared = await author.targets.prepare(target, choices[target.draftKey], addition, story);
      chapterTarget = { key: prepared.key, choice: prepared.choice };
      open = prepared.open;
      continue;
    }
    const source = scope === "chapter" ? chapter : series.plan;
    const next = await applyBoard(source, proposal, {
      pages: comic.pages, series: plans.series ?? series.plan, chapterNumber: series.chapter,
    });
    if (next !== source) plans[scope] = next;
  }
  return { plans, open, chapterTarget, destination };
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
  const [choices, setChoices] = useState<Record<string, string>>({});
  function route(target: ChapterDestination) {
    return author?.targets.route(target, choices[target.draftKey]);
  }
  function select(target: ChapterDestination, key: string) {
    setChoices(previous => ({ ...previous, [target.draftKey]: key }));
  }
  function reopen(target: ChapterDestination) {
    if (!author) return;
    run(async () => {
      const { open } = await author.targets.prepare(target, choices[target.draftKey], emptyPlan, author.series.plan, true);
      await open();
    });
  }

  function issue({ proposal, seriesId }: StoryGroup) {
    const { scope } = proposal;
    if (archived) return "Restaure cette conversation pour faire ton choix.";
    if (author?.series.loading || (seriesId && !author?.series.shared)) return "En attente de la série…";
    if (!author || author.series.seriesId !== seriesId) return "Cette proposition concerne une autre série.";
    if (scope !== "references" && storyEnabled === false) return "Réactive la trame dans Références.";
    if (scope === "collection") {
      if (author.targets.loading || !author.targets.ownerId) return "Vérification des brouillons…";
      if (proposal.webtoon !== !!author.comic.webtoon || proposal.source !== author.targets.current ||
          !sameMembers(proposal.members, author.targets.members))
        return "Les brouillons ont changé ou sont indisponibles sur cet appareil. Vérifie la liste avant de demander une nouvelle proposition.";
    }
    if ((scope === "series" || scope === "chapter" && proposal.destination) && (author.series.conflict || author.series.error))
      return "Vérifie la synchronisation dans Série.";
    if (scope === "chapter" && proposal.destination) return route(proposal.destination)?.issue;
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
      const collection = groups.find(g => g.proposal.scope === "collection");
      if (collection?.proposal.scope === "collection") {
        const { proposal } = collection;
        const { ownerId } = author.targets;
        if (scope !== "collection" || !ownerId || archived || storyEnabled === false)
          throw new Error("Vérifie la proposition de série avant de confirmer.");
        if (collection.outcome !== "applied") {
          const problem = issue(collection);
          if (problem) throw new Error(problem);
          await seriesDrafts(ownerId, proposal);
          if (!unchanged(author) || !sameMembers(proposal.members, latest.current?.targets.members))
            throw new Error("Les projets ont changé pendant la vérification.");
        }
        const { target } = proposal;
        const seriesId = await decide({ id: turn._id, draftKey, scope, apply,
          series: { title: proposal.title, plan: JSON.stringify(author.series.plan),
            ...(target && { targetId: target.id, after: target.after }) } });
        if (!seriesId || target && seriesId !== target.id) throw new Error("Rattachement non confirmé.");
        try {
          await seriesDrafts(ownerId, proposal, seriesId);
        } catch {
          throw new Error("Accord enregistré sur le compte. Vérifie les brouillons sur cet appareil puis reprends le rattachement dans la conversation.");
        }
        toast.success(`${proposal.members.length === 1 ? "Brouillon rattaché" : "Brouillons rattachés"} à « ${proposal.title} ».`);
        return;
      }
      for (const group of groups) {
        const problem = issue(group);
        if (problem) throw new Error(problem);
        const { proposal } = group;
        if (proposal.scope === "references" && proposal.cards.some(c => c.kind === "story") && author.guideDraft.getSnapshot())
          throw new Error("Enregistre ou annule les modifications en cours dans Histoire et univers.");
      }
      const prepared = await preparePlans(author, groups, choices);
      function checkDestination(now: Author | null) {
        const { chapterTarget, destination } = prepared;
        if (!chapterTarget || !destination) return;
        const choice = now?.targets.route(destination, choices[chapterTarget.key]).choice;
        if (!choice || choiceKey(choice) !== chapterTarget.choice)
          throw new Error("Le chapitre cible a changé. Vérifie le brouillon dans la conversation.");
      }
      checkDestination(latest.current);
      if (!unchanged(author)) throw new Error("Le projet a changé pendant la vérification. Réessaie.");
      // Un refus de fiche ne doit laisser aucune carte dans le projet.
      await decide({ id: turn._id, draftKey, scope, apply, chapterTarget: prepared.chapterTarget });
      if (!prepared.plans.chapter && !prepared.plans.series && !prepared.open) return;
      const now = latest.current;
      if (!now || now.series.seriesId !== author.series.seriesId)
        throw new Error("Projet fermé ou changé. Vérifie les cartes dans la conversation.");
      checkDestination(now);
      const ready = unchanged(author) ? prepared : await preparePlans(now, groups, choices);
      if (!unchanged(now)) throw new Error("Le projet a changé pendant la validation. Vérifie les cartes dans Trame.");
      now.applyPlans(ready.plans);
      await ready.open?.();
    });
  }

  return { author, busy, archived, choose, issue, route, select, reopen };
}
