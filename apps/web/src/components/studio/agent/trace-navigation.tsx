import { useContext, useState, type ReactNode } from "react";
import { StoryStudio } from "../script/story-studio";
import { useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { ComicPage } from "@/lib/comic/model";
import { ComparisonContent } from "./director-review";
import { MessageImagePreview } from "./message-image-preview";
import { SavedImage } from "./thumbnail";
import { TraceActions } from "./trace-action";
import { traceTargets } from "./trace-targets";
import type { Turn } from "./types";
import type { useDirector } from "./use-director";

type View = { kind: "card"; index: number } | { kind: "image"; title: string; file: Turn["outputs"][number] } |
  { kind: "compare" };

function CardSnapshot({ turn, index, draftKey }: { turn: Turn; index: number; draftKey: string }) {
  const card = useQuery(api.agent.studio.traceCard, { id: turn._id, index });
  return (
    <DialogContent aria-describedby={undefined} className="studio-scroll-area max-h-[88dvh] overflow-y-auto">
      <DialogTitle className="pr-5">{turn.trace.cards[index].name}</DialogTitle>
      {card ? (
        <>
          <p className="text-xs text-muted-foreground">Version jointe à cette demande</p>
          {card.kind !== "story" && card.image && <SavedImage file={card.image} draftKey={card.imageDraftKey ?? draftKey}
            alt={card.name} className="h-52 w-full bg-muted object-contain" />}
          <p className="text-sm leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">{card.description}</p>
        </>
      ) : <p role="status">{card === undefined ? "Chargement de la fiche…" : "Fiche indisponible."}</p>}
    </DialogContent>
  );
}

type Props = {
  draftKey: string;
  turn: Turn;
  pages: ComicPage[];
  plan?: AgentPlan;
  director?: ReturnType<typeof useDirector>;
  children: ReactNode;
};

export function TraceNavigation({ children, turn, pages, draftKey, plan, director }: Props) {
  const [view, setView] = useState<View>();
  const studio = useContext(StoryStudio);
  const { locate, images, changes, correction } = traceTargets(turn, pages, plan, director?.current);
  const comparison = director?.comparison;
  return (
    <TraceActions value={{
      changes,
      card: index => setView({ kind: "card", index }),
      action(step) {
        if (step.status === "interrupted") return;
        const board = step.board;
        if (studio && board)
          return { title: "Ouvrir dans Trame", open: () => studio.openBoard(board.scope, board.node) };
        const index = step.cardIndex;
        if (index !== undefined && turn.trace?.cards[index])
          return { title: "Ouvrir la fiche", open: () => setView({ kind: "card", index }) };
        if (comparison && (step.tool === "compareComposition" || step.tool === "directComposition"))
          return { title: "Comparer avant et après", open: () => setView({ kind: "compare" }) };
        const target = step.correctedCommands ? correction(step.correctedCommands)
          : step.image ? images.get(step.image) : step.location && locate(step.location);
        if (target) return { title: "Voir sur le canevas", target };
        const file = step.reference ?? (step.image && turn.outputs[step.image - 1]);
        if (file) return {
          title: step.reference ? "Ouvrir la référence" : "Agrandir l’illustration",
          open: () => setView({ kind: "image", title: step.target ?? step.label, file }),
        };
      },
    }}>
      {children}
      {view && (
        <Dialog open={view.kind !== "compare" || !!comparison} onOpenChange={open => { if (!open) setView(undefined); }}>
          {view.kind === "card" && <CardSnapshot turn={turn} index={view.index} draftKey={draftKey} />}
          {view.kind === "image" && (
            <MessageImagePreview title={view.title} source={{ kind: "saved", draftKey, file: view.file }} />
          )}
          {view.kind === "compare" && comparison && (
            <ComparisonContent comparison={comparison} verdict={turn.direction?.verdict} />
          )}
        </Dialog>
      )}
    </TraceActions>
  );
}
