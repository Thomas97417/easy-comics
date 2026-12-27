import { useContext } from "react";
import { StoryStudio } from "../script/story-studio";
import { Check, ChevronUp, LoaderCircle, X } from "lucide-react";
import { isImageCommand, type AgentPlan } from "@my-better-t-app/backend/agent/commands";
import type { ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/comic/agent/costs";
import { illustrationTargets } from "@/lib/comic/agent/activity";
import { organizeStoryboard } from "@/lib/comic/agent/storyboard";
import type { ComicPage } from "@/lib/comic/model";
import { GeneratedImages } from "./message-images";
import { DrawingActivity } from "./drawing-activity";
import { Storyboard } from "./storyboard";
import { StoryProposals } from "./story-proposals";
import { PlanningActivity } from "./planning-activity";
import { WorkPlanPanel } from "./work-plan-panel";
import { TraceNavigation } from "./trace-navigation";
import { MessageViewport } from "./message-viewport";
import { MessageExchange, type PendingMessage } from "./message-exchange";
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
  pending?: PendingMessage;
  loadEarlier?: () => void;
  loadingEarlier: boolean;
  visible: boolean;
  busy: boolean;
  archived?: boolean;
  storyEnabled?: boolean;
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
          {!!turn.storyProposals?.length && "Planches · "}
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
  pending,
  loadEarlier,
  loadingEarlier,
  visible,
  busy,
  archived,
  storyEnabled,
  run,
  check,
  proposal,
  connections,
  openConnections,
}: Props) {
  const author = useContext(StoryStudio);
  const messages = pending ? [...turns, pending] : turns;
  const latest = messages.at(-1)?.requestId ?? turns.at(-1)?._id;

  return (
    <MessageViewport visible={visible} latest={latest}>
      {(loadEarlier || loadingEarlier) && (
        <div className="mx-auto max-w-3xl px-5 py-2">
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
      <ol aria-label="Conversation avec l’agent" className="mx-auto max-w-3xl">
        {messages.map((turn) => {
          if (!("_id" in turn)) return <MessageExchange key={turn.requestId} draftKey={draftKey} message={turn} />;
          const plan: AgentPlan | undefined = turn.plan ? JSON.parse(turn.plan) : undefined;
          const current = turn._id === active?._id;
          const count = plan?.commands.filter(isImageCommand).length ?? 0;
          const hasActions =
            !!plan?.commands.length && (current || turn.status === "applied" || turn.outputs.length > 0);
          const sheets = plan && (hasActions || count) ? organizeStoryboard(plan.commands, pages, turn.storyboardSource) : [];
          const targets = illustrationTargets(sheets);
          const partial = current && turn.status === "planning" && turn.partial && (
            <p className="whitespace-pre-wrap" aria-busy="true">{turn.partial}</p>
          );
          // Keep the new comment within view when the journal has grown beyond the chat height.
          const hasHistory = !!turn.operations?.length;
          return (
            <MessageExchange key={turn.requestId ?? turn._id} draftKey={draftKey} message={turn}>
              {!hasHistory && partial}
              <WorkPlanPanel turn={turn} plan={plan} proposal={current ? proposal : undefined} />
              <TraceNavigation turn={turn} pages={pages} draftKey={draftKey} plan={plan}
                director={current ? proposal.director : undefined}>
                <PlanningActivity turn={turn} targets={targets} preview={current ? proposal.director.current : undefined} />
              </TraceNavigation>
              {hasHistory && partial}
              {plan && <p className="whitespace-pre-wrap">{plan.message}</p>}
              {turn.storyProposals?.length ? (
                <StoryProposals turn={turn} draftKey={draftKey} busy={busy} run={run}
                  archived={archived} storyEnabled={storyEnabled} />
              ) : author && plan && !plan.commands.length && (
                <Button variant="link" className="h-auto cursor-pointer p-0 text-[11px]" onClick={() => author.collect(plan.message)}>
                  + Garder comme idée du chapitre
                </Button>
              )}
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
              {current && (turn.status === "drawing" || turn.status === "failed") && count > 0 && (
                <DrawingActivity turn={turn} sheets={sheets} targets={targets} />
              )}
              <GeneratedImages
                draftKey={draftKey}
                turn={turn}
                generationTotal={current && turn.status === "drawing" ? count : 0}
              />
              <TurnSummary turn={turn} />
              <DirectorReview turn={turn} director={current ? proposal.director : undefined}
                connections={connections} disabled={busy} run={run} />
              {replay && turn.status === "applied" && !turn.excluded?.length && !!turn.outputs.length &&
                plan && canDirect(plan) && !plan.commands.some(c => c.tool === "createPage" || c.tool === "editImage") && (
                <div className="space-y-1">
                  <Button type="button" variant="outline" size="sm" className="rounded-md"
                    disabled={busy} onClick={() => replay(turn._id)}>Recomposer avec Directeur</Button>
                  <p className="text-[11px] leading-4 text-muted-foreground">Nouvelle page, mêmes illustrations. Le nombre d’appels de chat dépend du rendu.</p>
                </div>
              )}
              {current && (
                <TurnActivity
                  turn={turn}
                  imageCount={count}
                  busy={busy}
                  connections={connections}
                  openConnections={openConnections}
                  run={run}
                  proposal={proposal}
                />
              )}
            </MessageExchange>
          );
        })}
      </ol>
    </MessageViewport>
  );
}
