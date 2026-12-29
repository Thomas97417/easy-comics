import { ArrowUpRight, Link2, RotateCcw } from "lucide-react";
import { useContext } from "react";
import { connect, sequenceLinks } from "@my-better-t-app/backend/story-graph";
import { maxLinks, type StoryPlan } from "@my-better-t-app/backend/story-plan";
import type { BoardProposal } from "@my-better-t-app/backend/agent/story-edits";
import { Button } from "@/components/ui/button";
import { linkedChapters } from "@/lib/comic/story/chapter-drafts";
import { ProjectGroups } from "../projects/project-navigation";
import type { StoryGroup, StoryReview } from "./use-story-review";
import type { Turn } from "./types";

function boardActions(plan: StoryPlan, proposal: BoardProposal) {
  const aliases = new Map(proposal.keys);
  const ids = proposal.edit.nodes.flatMap(node => aliases.get(node.id) ?? []);
  const cards = ids.flatMap(id => plan.beats.find(beat => beat.id === id) ?? []);
  if (ids.length && !cards.length) return { restore: true };
  // Anciennes propositions sans relations. Ne jamais modifier un graphe déjà relié.
  if (cards.length < 2 || cards.length !== ids.length || proposal.edit.independent || proposal.edit.links.length ||
      plan.links.some(link => ids.includes(link.from) || ids.includes(link.to))) return;
  const links = sequenceLinks(cards, plan.threads[0].id);
  if (links.length && plan.links.length + links.length <= maxLinks) return { links };
}

export function AppliedStoryActions({ group, turn, review }: { group: StoryGroup; turn: Turn; review: StoryReview }) {
  const groups = useContext(ProjectGroups);
  const { author, busy } = review;
  const { proposal, seriesId } = group;
  if (proposal.scope === "collection") {
    const destination = proposal.target?.id ?? proposal.createdId;
    if (!author || !destination || !groups) return null;
    const remaining = linkedChapters(proposal.members.filter(m => !m.projectId), groups);
    if (remaining.length) return (
      <Button type="button" size="sm" variant="link" disabled={busy || review.archived}
        onClick={() => review.choose(turn, [group], true)}>
        Terminer le rattachement local <RotateCcw aria-hidden />
      </Button>
    );
    if (author.series.seriesId !== destination) return null;
    return (
      <Button type="button" size="sm" variant="link" onClick={() => author.openBoard("series")}>
        Ouvrir la série dans Trame <ArrowUpRight aria-hidden />
      </Button>
    );
  }
  if (!author || author.series.seriesId !== seriesId) return null;
  const { scope, rows } = proposal;
  if (scope === "chapter" && proposal.destination) {
    const target = proposal.destination;
    const route = review.route(target);
    if (route?.create && target.confirmed === target.draftKey) return (
      <Button type="button" size="sm" variant="link" disabled={busy || !!review.issue(group)}
        onClick={() => review.choose(turn, [group], true)}>
        Créer le brouillon validé <RotateCcw aria-hidden />
      </Button>
    );
    return (
      <Button type="button" size="sm" variant="link" disabled={busy || !route?.choice || route.create}
        title={route?.issue} onClick={() => review.reopen(target)}>
        Ouvrir le chapitre {target.number} <ArrowUpRight aria-hidden />
      </Button>
    );
  }
  const plan = scope === "series" ? author.series.plan : author.chapter;
  const actions = proposal.scope !== "references" && !review.issue(group) ? boardActions(plan, proposal) : undefined;
  const links = actions?.links;
  return (
    <div className="flex flex-wrap items-center gap-1 px-1 pb-1">
      <Button type="button" size="sm" variant="link"
        onClick={() => scope === "references" ? author.openReferences()
          : author.openBoard(scope, rows.find(r => r.node)?.node)}>
        Ouvrir dans Trame <ArrowUpRight aria-hidden />
      </Button>
      {actions?.restore && (
        <Button type="button" size="sm" variant="ghost" disabled={busy}
          onClick={() => review.choose(turn, [group], true)}>
          <RotateCcw aria-hidden />Rétablir les cartes
        </Button>
      )}
      {links && (
        <Button type="button" size="sm" variant="ghost" disabled={busy}
          title="Ajouter des liens « Puis » dans l’ordre des cartes de chaque fil"
          onClick={() => author.applyPlans({ [scope]: links.reduce(connect, plan) })}>
          <Link2 aria-hidden />Relier les cartes
        </Button>
      )}
    </div>
  );
}
