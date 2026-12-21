import { useEffect, useRef } from "react";
import { Check, ChevronUp, LoaderCircle, Sparkles, X } from "lucide-react";
import { isImageCommand, type AgentPlan } from "@my-better-t-app/backend/agent/commands";
import type { ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/comic/agent/costs";
import { illustrationTargets } from "@/lib/comic/agent/activity";
import { organizeStoryboard } from "@/lib/comic/agent/storyboard";
import type { ComicPage } from "@/lib/comic/model";
import { GeneratedImages, MessageAttachments } from "./message-images";
import { Storyboard } from "./storyboard";
import { PlanningActivity } from "./planning-activity";
import { WorkPlanPanel } from "./work-plan-panel";
import { TraceNavigation } from "./trace-navigation";
import { MessageAnnotations } from "./message-annotations";
import { draftForTurn, type StoryboardDraft } from "./use-storyboard-draft";
import { TurnActivity } from "./turn-activity";
import { DirectorReview } from "./director-review";
import { canDirect } from "@my-better-t-app/backend/agent/direction";
import type { Conversation, OpenConnections, Turn } from "./types";
import type { useProposal } from "./use-proposal";

type Props = {
  replay?: (source: Turn["_id"]) => void;
  draftKey: string;
  pages: ComicPage[];
  webtoon?: boolean;
  active?: Turn;
  draft: StoryboardDraft;
  turns: Conversation["turns"];
  loadEarlier?: () => void;
  loadingEarlier: boolean;
  visible: boolean;
  hidden: boolean;
  busy: boolean;
  run: (action: () => Promise<unknown>) => void;
  check: (plan: AgentPlan) => void;
  proposal: ReturnType<typeof useProposal>;
  connections: ProviderConnections;
  openConnections: OpenConnections;
};

function TurnSummary({ turn }: { turn: Turn }) {
  const completed = turn.status === "applied" || turn.status === "dismissed";
  const hasCosts = turn.status !== "planning" && (turn.spent > 0 || !turn.costKnown);
  const Icon = turn.status === "applied" ? Check : X;
  if (!completed && !hasCosts) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] leading-4 text-muted-foreground">
      {completed && (
        <span className="inline-flex items-center gap-1">
          <Icon aria-hidden="true" className="size-3.5 shrink-0" />
          {turn.status === "applied" ? turn.excluded?.length ? "Appliquée en partie" : "Appliquée au projet" : "Proposition écartée"}
        </span>
      )}
      {hasCosts && (
        <span className="tabular-nums">
          {!turn.costKnown && turn.spent === 0
            ? "Coût selon le fournisseur"
            : `${turn.costKnown ? "Coût" : "Coût partiel"} · ${money(turn.spent)}`}
        </span>
      )}
    </div>
  );
}

export function Messages({
  replay,
  draftKey,
  pages,
  webtoon,
  active,
  draft,
  turns,
  loadEarlier,
  loadingEarlier,
  visible,
  hidden,
  busy,
  run,
  check,
  proposal,
  connections,
  openConnections,
}: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const keepLatestInView = useRef(true);
  const latest = turns.at(-1)?._id;

  useEffect(() => {
    keepLatestInView.current = true;
  }, [latest, visible]);

  useEffect(() => {
    const scroll = viewport.current;
    if (visible && !hidden && scroll && keepLatestInView.current) scroll.scrollTop = scroll.scrollHeight;
  }, [visible, hidden, latest, active?.status, active?.direction?.stage, active?.outputs.length, active?.partial, active?.calls, active?.operations?.length]);

  return (
    <div
      ref={viewport}
      hidden={hidden}
      className="studio-scroll-area min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:auto]"
      onScroll={(event) => {
        const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
        keepLatestInView.current = scrollHeight - scrollTop - clientHeight < 72;
      }}
    >
      {(loadEarlier || loadingEarlier) && (
        <div className="border-b px-4 py-2">
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2 cursor-pointer rounded-md px-2 text-muted-foreground"
            disabled={loadingEarlier}
            onClick={loadEarlier}
          >
            {loadingEarlier ? (
              <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
            ) : (
              <ChevronUp aria-hidden="true" />
            )}
            {loadingEarlier ? "Chargement…" : "Afficher les échanges précédents"}
          </Button>
        </div>
      )}
      <ol aria-label="Conversation avec l’agent" className="divide-y">
        {turns.map((turn) => {
          const plan: AgentPlan | undefined = turn.plan ? JSON.parse(turn.plan) : undefined;
          const current = turn._id === active?._id;
          const count = plan?.commands.filter(isImageCommand).length ?? 0;
          const hasActions =
            !!plan?.commands.length && (current || turn.status === "applied" || turn.outputs.length > 0);
          const sheets = plan && (hasActions || count) ? organizeStoryboard(plan.commands, pages, turn.storyboardSource) : [];
          const targets = illustrationTargets(sheets);
          return (
            <li key={turn._id} className="space-y-4 px-4 py-4 text-[13px] leading-5 [overflow-wrap:anywhere]">
              <article
                aria-label="Votre message"
                className="ml-auto w-fit max-w-[92%] space-y-1.5 rounded-lg rounded-tr-sm border border-brand/25 bg-accent/70 px-3 py-2.5"
              >
                <h3 className="text-[11px] leading-4 font-semibold text-accent-foreground">Vous</h3>
                <p className="whitespace-pre-wrap">{turn.text}</p>
                {!!turn.annotations?.length && <MessageAnnotations notes={turn.annotations} />}
                <MessageAttachments draftKey={draftKey} turn={turn} />
              </article>

              <article aria-label="Réponse de l’agent" className="space-y-2.5">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold">
                  <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
                  Agent IA
                </h3>
                <WorkPlanPanel turn={turn} plan={plan} proposal={current ? proposal : undefined} />
                <TraceNavigation turn={turn} pages={pages} draftKey={draftKey} plan={plan}
                  director={current ? proposal.director : undefined}>
                  <PlanningActivity turn={turn} targets={targets} preview={current ? proposal.director.current : undefined} />
                </TraceNavigation>
                {current && turn.status === "planning" && turn.partial && (
                  <p className="whitespace-pre-wrap" aria-busy="true">{turn.partial}</p>
                )}
                {plan && <p className="whitespace-pre-wrap">{plan.message}</p>}
                <GeneratedImages draftKey={draftKey} outputs={turn.outputs} />
                {hasActions && plan && (
                  <Storyboard
                    sheets={sheets}
                    draftKey={draftKey}
                    pages={pages}
                    webtoon={webtoon}
                    turn={turn}
                    plan={plan}
                    proposal={current ? proposal : undefined}
                    draft={draftForTurn(draft, turn)}
                    check={check}
                    run={run}
                    busy={busy}
                    connections={connections}
                    openConnections={openConnections}
                  />
                )}
                <TurnSummary turn={turn} />
                <DirectorReview turn={turn} director={current ? proposal.director : undefined} />
                {replay && turn.status === "applied" && !turn.excluded?.length && !!turn.outputs.length &&
                  plan && canDirect(plan) && !plan.commands.some(c => c.tool === "createPage" || c.tool === "editImage") && (
                  <div className="space-y-1">
                    <Button type="button" variant="outline" size="sm" className="rounded-md"
                      disabled={busy} onClick={() => replay(turn._id)}>Recomposer avec Directeur</Button>
                    <p className="text-[11px] leading-4 text-muted-foreground">Nouvelle page, mêmes illustrations. Jusqu’à 2 appels de chat.</p>
                  </div>
                )}
                {current && (
                  <TurnActivity
                    target={targets.get(turn.outputs.length + 1)}
                    turn={turn}
                    turns={turns}
                    imageCount={count}
                    busy={busy}
                    connections={connections}
                    openConnections={openConnections}
                    run={run}
                    proposal={proposal}
                  />
                )}
              </article>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
