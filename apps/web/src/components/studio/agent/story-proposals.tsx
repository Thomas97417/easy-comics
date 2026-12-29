import { Check, CheckCheck, ChevronRight, Waypoints } from "lucide-react";
import type { StoryRow } from "@my-better-t-app/backend/agent/story-edits";
import { Button } from "@/components/ui/button";
import { AppliedStoryActions } from "./applied-story-actions";
import { ChapterProposal, useTargetPages } from "./chapter-proposal";
import { SeriesNotice, seriesButton, useSeriesProposal } from "./series-proposal";
import type { StoryGroup, StoryReview } from "./use-story-review";
import { proposalCount, storyAreas } from "./story-areas";
import type { Turn } from "./types";

type Props = { turn: Turn; review: StoryReview };

function Change({ row }: { row: StoryRow }) {
  return (
    <li className="space-y-1 py-2.5 first:pt-0 last:pb-0">
      <div className="text-[11px] font-medium text-muted-foreground">{row.label}</div>
      {row.before && (
        <details>
          <summary className="w-fit cursor-pointer text-[11px] text-muted-foreground hover:text-foreground">Version à l’envoi</summary>
          <p className="mt-1 border-l-2 pl-2 whitespace-pre-wrap text-muted-foreground">{row.before}</p>
        </details>
      )}
      <p className="border-l-2 border-primary/60 pl-2 whitespace-pre-wrap">{row.after}</p>
      {row.plainText && <p className="text-[11px] text-muted-foreground">Le nouveau texte remplace la mise en forme de la carte.</p>}
    </li>
  );
}

function Review({ group: initial, turn, review, grouped }: Props & { group: StoryGroup; grouped: boolean }) {
  const { busy, archived, choose } = review;
  const { group, issue: seriesIssue } = useSeriesProposal(initial, review.author?.targets.ownerId);
  const { proposal, outcome, seriesId } = group;
  const { scope, rows } = proposal;
  const { Icon } = storyAreas[scope];
  const target = scope === "chapter" ? proposal.destination : undefined;
  useTargetPages(outcome === "dismissed" ? undefined : target, review);
  const existing = proposal.scope === "collection" ? proposal.target : undefined;
  const title = existing ? "Rattacher à une série" : target ? "Chapitre " + target.number : storyAreas[scope].title;
  const applied = outcome === "applied";
  const issue = review.issue(group) ?? seriesIssue ?? (scope === "collection" &&
    turn.storyProposals?.some(g => g.proposal.scope !== "collection" && !g.outcome)
    ? "Applique ou écarte les autres propositions de cette réponse avant le rattachement." : undefined);

  return (
    <section aria-label={"Proposition · " + title} className="overflow-hidden rounded-xl border bg-card text-xs leading-5 wrap-anywhere">
      <details open={!outcome} className="group/changes">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-1.5 px-3 py-2.5 hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
          <Icon className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="mr-auto flex min-w-0 flex-wrap items-baseline gap-x-1.5">
            <span className="font-semibold">{title}</span>
            <span className="text-muted-foreground @max-[350px]/chat:sr-only">{proposalCount(proposal)}</span>
          </span>
          <span className="inline-flex items-center gap-1 font-medium">
            {applied && <Check aria-hidden className="size-3.5 text-primary" />}
            {applied ? "Appliquée" : outcome ? "Écartée" : "À valider"}
          </span>
          <ChevronRight className="size-3.5 shrink-0 group-open/changes:rotate-90" aria-hidden />
        </summary>
        {existing?.summary && <p className="border-t bg-muted/25 px-3 py-2 text-muted-foreground">{existing.summary}</p>}
        <ol className="studio-scroll-area max-h-80 divide-y overflow-y-auto border-t px-3 py-3">
          {rows.map((row, i) => <Change key={i} row={row} />)}
        </ol>
      </details>
      {!outcome && (
        <div className="space-y-2 border-t bg-muted/25 px-3 py-2">
          {target && <ChapterProposal target={target} review={review} changes={rows.length > 1} />}
          {proposal.scope === "collection" && <SeriesNotice proposal={proposal} />}
          {issue ? <p className="text-muted-foreground">{issue}</p> : seriesId && scope !== "chapter" && (
            <p className="text-muted-foreground">Partagé entre les chapitres de la série.</p>
          )}
          {!archived && <div className="flex flex-wrap justify-end gap-1.5">
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => choose(turn, [group], false)}>Écarter</Button>
            <Button type="button" size="sm" className="rounded-md" variant={grouped ? "outline" : "default"}
              disabled={busy || !!issue} onClick={() => choose(turn, [group], true)}>
              {proposal.scope === "collection" ? seriesButton(proposal) :
                target ? review.route(target)?.create ? "Créer et ouvrir" : rows.length > 1 ? "Ouvrir et appliquer" : "Ouvrir" : "Appliquer"}
            </Button>
          </div>}
        </div>
      )}
      {applied && <AppliedStoryActions group={group} turn={turn} review={review} />}
    </section>
  );
}

export function StoryBatch({ turn, review, pinned }: Props & { pinned?: boolean }) {
  const groups = turn.storyProposals?.filter(group => !group.outcome && group.proposal.scope !== "collection") ?? [];
  if (review.archived || !turn.plan || groups.length < 2) return null;
  const issue = groups.map(review.issue).find(Boolean);
  return (
    <div className={pinned ? "mx-auto w-full max-w-3xl shrink-0 px-3 pt-1.5 @min-[500px]/chat:px-5" : undefined}>
      <div role="group" aria-label="Validation des propositions de Trame"
        className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 rounded-xl border bg-card px-2 py-2 text-xs @min-[350px]/chat:px-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Waypoints aria-hidden className="hidden size-4 shrink-0 text-primary @min-[400px]/chat:block" />
          <div className="min-w-0">
            <p className="font-medium">{groups.length} propositions à valider</p>
            <p className="text-[11px] leading-4 text-muted-foreground @max-[300px]/chat:sr-only">
              {groups.map(({ proposal }) => proposal.scope === "chapter" && proposal.destination
                ? (review.route(proposal.destination)?.create ? "Créer le chapitre " : "Ouvrir le chapitre ") + proposal.destination.number
                : storyAreas[proposal.scope].title).join(" · ")}
            </p>
          </div>
        </div>
        <Button type="button" size="sm" className="rounded-lg @max-[350px]/chat:px-2" disabled={review.busy || !!issue}
          title={pinned ? "Accepter les propositions de Trame de la dernière réponse" : "Accepter les propositions de Trame de cette réponse"}
          onClick={() => review.choose(turn, groups, true)}>
          <CheckCheck aria-hidden className="@max-[350px]/chat:hidden" />Tout accepter
        </Button>
        {issue && <p className="basis-full text-[11px] text-muted-foreground">{issue}</p>}
      </div>
    </div>
  );
}

export function StoryProposals({ latest, ...props }: Props & { latest: boolean }) {
  const grouped = (props.turn.storyProposals?.filter(group => !group.outcome && group.proposal.scope !== "collection").length ?? 0) > 1;
  return (
    <>
      {!latest && <StoryBatch {...props} />}
      {props.turn.storyProposals?.map(group => <Review key={group.proposal.scope} {...props} group={group} grouped={grouped} />)}
    </>
  );
}
