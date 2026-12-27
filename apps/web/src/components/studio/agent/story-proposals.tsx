import { useContext, useLayoutEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { ArrowUpRight, BookOpen, Check, ChevronRight, Library, Waypoints } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { applyBoard, type StoryRow } from "@my-better-t-app/backend/agent/story-edits";
import { Button } from "@/components/ui/button";
import { StoryStudio } from "../script/story-studio";
import type { Turn } from "./types";

type Group = NonNullable<Turn["storyProposals"]>[number];
type Props = {
  draftKey: string;
  turn: Turn;
  busy: boolean;
  archived?: boolean;
  storyEnabled?: boolean;
  run: (action: () => Promise<unknown>) => void;
};

const areas = {
  series: { title: "Série", Icon: Waypoints },
  chapter: { title: "Chapitre", Icon: BookOpen },
  references: { title: "Références", Icon: Library },
};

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

function Review({ group, busy, draftKey, turn, archived, storyEnabled, run }: Props & { group: Group }) {
  const author = useContext(StoryStudio);
  const latest = useRef(author);
  useLayoutEffect(() => {
    latest.current = author;
    return () => { latest.current = null; };
  }, [author]);
  const decide = useMutation(api.agent.storyReview.decide);
  const { proposal, outcome, seriesId } = group;
  const { scope, rows } = proposal;
  const { title, Icon } = areas[scope];
  const applied = outcome === "applied";
  const wrongSeries = !author || author.series.seriesId !== seriesId;
  const unavailable = author?.series.loading || (!!seriesId && !author?.series.shared);
  const issue = archived ? "Restaure cette conversation pour faire ton choix."
    : unavailable ? "En attente de la série…"
    : wrongSeries ? "Cette proposition concerne une autre série."
    : scope !== "references" && storyEnabled === false ? "Réactive la trame dans Références."
    : scope === "series" && (author.series.conflict || author.series.error) ? "Vérifie la synchronisation dans Série."
    : undefined;

  function choose(apply: boolean) {
    run(async () => {
      if (apply && author) {
        if (issue) throw new Error(issue);
        if (proposal.scope === "references") {
          if (proposal.cards.some(c => c.kind === "story") && author.guideDraft.getSnapshot())
            throw new Error("Enregistre ou annule les modifications en cours dans Histoire et univers.");
        } else {
          const { series, chapter, comic } = author;
          const source = scope === "chapter" ? chapter : series.plan;
          const plan = await applyBoard(source, proposal, {
            pages: comic.pages, series: series.plan, chapterNumber: series.chapter,
          });
          const now = latest.current;
          if (!now || now.comic !== comic || now.series.plan !== series.plan || now.series.seriesId !== seriesId)
            throw new Error("Le projet a changé pendant la vérification. Réessaie.");
          if (plan !== source) {
            if (scope === "chapter") now.changeChapter(plan);
            else now.series.change(() => plan);
          }
        }
      }
      await decide({ id: turn._id, draftKey, scope, apply });
    });
  }

  return (
    <section aria-label={"Proposition · " + title} className="overflow-hidden rounded-xl border bg-card text-xs leading-5 wrap-anywhere">
      <details open={!outcome} className="group/changes">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-1.5 px-3 py-2.5 hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
          <Icon className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="font-semibold">{title}</span>
          <span className="mr-auto text-muted-foreground">{rows.length} changement{rows.length > 1 ? "s" : ""}</span>
          <span className="inline-flex items-center gap-1 font-medium">
            {applied && <Check aria-hidden className="size-3.5 text-primary" />}
            {applied ? "Appliquée" : outcome ? "Écartée" : "À valider"}
          </span>
          <ChevronRight className="size-3.5 shrink-0 group-open/changes:rotate-90" aria-hidden />
        </summary>
        <ol className="studio-scroll-area max-h-80 divide-y overflow-y-auto border-t px-3 py-3">
          {rows.map((row, i) => <Change key={i} row={row} />)}
        </ol>
      </details>
      {!outcome && (
        <div className="space-y-2 border-t bg-muted/25 px-3 py-2">
          {issue ? <p className="text-muted-foreground">{issue}</p> : seriesId && scope !== "chapter" && (
            <p className="text-muted-foreground">Partagé entre les chapitres de la série.</p>
          )}
          {!archived && <div className="flex flex-wrap justify-end gap-1.5">
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => choose(false)}>Écarter</Button>
            <Button type="button" size="sm" disabled={busy || !!issue} onClick={() => choose(true)}>Appliquer</Button>
          </div>}
        </div>
      )}
      {applied && author && !wrongSeries && (
        <Button type="button" size="sm" variant="link" className="ml-1 mb-1"
          onClick={() => scope === "references" ? author.openReferences()
            : author.openBoard(scope, rows.find(r => r.node)?.node)}>
          Ouvrir dans Trame <ArrowUpRight aria-hidden />
        </Button>
      )}
    </section>
  );
}

export function StoryProposals(props: Props) {
  return props.turn.storyProposals?.map(group => <Review key={group.proposal.scope} {...props} group={group} />);
}
