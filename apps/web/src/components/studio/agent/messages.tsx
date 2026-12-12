import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { LoaderCircle, Sparkles } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { isImageCommand, type AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { Button } from "@/components/ui/button";
import { SavedImage } from "./thumbnail";
import { money, Storyboard } from "./storyboard";
import type { Conversation, Turn } from "./types";
import type { useProposal } from "./use-proposal";

type Props = {
  draftKey: string;
  active?: Turn;
  turns: Conversation["turns"];
  loadEarlier?: () => void;
  visible: boolean;
  busy: boolean;
  run: (action: () => Promise<unknown>) => void;
  check: (plan: AgentPlan) => void;
  proposal: ReturnType<typeof useProposal>;
  connected: boolean;
};

export function Welcome() {
  return (
    <div className="my-auto px-2 py-5 text-center">
      <span className="mx-auto mb-3 grid size-11 place-items-center rounded-2xl bg-accent text-primary">
        <Sparkles className="size-5" />
      </span>
      <h2 className="text-sm font-bold tracking-tight">Que voulez-vous créer ?</h2>
      <p className="mx-auto mt-2 max-w-60 text-xs leading-5 text-muted-foreground">
        Imaginez jusqu’à quatre planches, illustrez une case ou retouchez votre sélection. Vous validerez le
        découpage avant la génération des images.
      </p>
    </div>
  );
}

export function Messages({
  draftKey,
  active,
  turns,
  loadEarlier,
  visible,
  busy,
  run,
  check,
  proposal,
  connected,
}: Props) {
  const end = useRef<HTMLDivElement>(null);
  const resume = useMutation(api.agent.turns.resume);
  const finish = useMutation(api.agent.turns.finish);
  useEffect(() => {
    if (visible) end.current?.scrollIntoView({ block: "nearest" });
  }, [visible, turns.at(-1)?._id, active?.status, active?.outputs.length]);
  return (
    <div className="studio-scroll-area flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-3 py-4 text-xs leading-5">
      {turns.length === 0 && <Welcome />}
      {loadEarlier && (
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 cursor-pointer rounded-lg text-xs"
          onClick={loadEarlier}
        >
          Afficher les échanges précédents
        </Button>
      )}
      {turns.map((turn) => {
        const plan: AgentPlan | undefined = turn.plan ? JSON.parse(turn.plan) : undefined;
        const count = plan?.commands.filter(isImageCommand).length ?? 0;
        const current = turn._id === active?._id;
        const working = turn.status === "planning" || turn.status === "drawing";
        return (
          <article key={turn._id} className="grid gap-3 [overflow-wrap:anywhere]">
            <div className="ml-6 justify-self-end rounded-2xl rounded-br-sm bg-accent px-3 py-2 text-accent-foreground">
              {!!turn.attachments.length && (
                <div className="mb-1 flex flex-wrap gap-1">
                  {turn.attachments.map((file) => (
                    <SavedImage key={file} draftKey={draftKey} file={file} alt="Pièce jointe" />
                  ))}
                </div>
              )}
              <p className="whitespace-pre-wrap">{turn.text}</p>
            </div>
            <div className="grid min-w-0 gap-2">
              <h3 className="flex items-center gap-1.5 font-semibold">
                <Sparkles className="size-3.5 text-primary" />
                Agent IA
              </h3>
              {plan && <p className="whitespace-pre-wrap">{plan.message}</p>}
              {(current || turn.status === "applied" || turn.outputs.length > 0) &&
                plan &&
                plan.commands.length > 0 && (
                  <Storyboard
                    draftKey={draftKey}
                    turn={turn}
                    plan={plan}
                    check={check}
                    run={run}
                    busy={busy || !connected}
                  />
                )}
              {working && (
                <div role="status" className="grid gap-2 text-muted-foreground">
                  <span className="flex items-center gap-2">
                    <LoaderCircle className="size-3.5 animate-spin text-primary" />
                    {turn.status === "planning"
                      ? "Préparation de la proposition…"
                      : "Illustrations · " + turn.outputs.length + " / " + count}
                  </span>
                  {count > 0 && (
                    <progress className="h-1 w-full accent-primary" value={turn.outputs.length} max={count} />
                  )}
                </div>
              )}
              {turn.status === "applied" && (
                <p className="text-[11px] font-medium text-primary">Proposition appliquée</p>
              )}
              {turn.status === "dismissed" && <p className="text-muted-foreground">Proposition écartée</p>}
              {(turn.spent > 0 || !turn.costKnown) && (
                <p className="text-[10px] text-muted-foreground">
                  {turn.costKnown ? "Coût" : "Coût partiel"} · {money(turn.spent)}
                </p>
              )}
              {current && turn.status === "failed" && (
                <>
                  <p role="alert" className="text-destructive">
                    {turn.error}
                  </p>
                  <Button
                    className="cursor-pointer rounded-lg"
                    variant="outline"
                    disabled={busy || !connected}
                    onClick={() => run(() => resume({ id: turn._id }))}
                  >
                    {count
                      ? "Reprendre · " + turn.outputs.length + " / " + count + " terminées"
                      : "Réessayer"}
                  </Button>
                </>
              )}
              {current && turn.status === "ready" && (
                <>
                  {proposal.failure && (
                    <p role="alert" className="text-destructive">
                      {proposal.failure}
                    </p>
                  )}
                  <Button
                    className="cursor-pointer rounded-lg"
                    disabled={proposal.loading}
                    onClick={proposal.inspect}
                  >
                    {proposal.loading ? "Chargement des planches…" : "Voir sur le canevas"}
                  </Button>
                </>
              )}
              {current && (
                <Button
                  className="cursor-pointer rounded-lg text-muted-foreground"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => run(() => finish({ id: turn._id, applied: false }))}
                >
                  {working ? "Arrêter après cet appel" : "Écarter la proposition"}
                </Button>
              )}
            </div>
          </article>
        );
      })}
      <div ref={end} />
    </div>
  );
}
