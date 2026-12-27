import { useContext, useState } from "react";
import { BookOpen, Check, Layers3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TraceAction, TraceActions } from "./trace-action";
import { TraceCanvas } from "./trace-canvas";
import type { Turn } from "./types";

export function TraceLinks({ turn }: { turn: Turn }) {
  const actions = useContext(TraceActions);
  const canvas = useContext(TraceCanvas);
  const [all, setAll] = useState(false);
  const changes = canvas && actions ? actions.changes : [];
  const cards = turn.trace?.cards ?? [];
  const memory = turn.trace?.memoryPages;
  const live = turn.status === "planning" || (turn.status === "failed" && !turn.plan);
  if (!changes.length && !cards.length && !memory) return null;
  if (live) return (
    <div className="space-y-1.5 text-xs text-muted-foreground">
      {!!memory && (
        <div className="flex items-center gap-1.5">
          <Check aria-hidden className="size-3.5 shrink-0" />
          {memory === 1 ? "1 page fournie en contexte" : `${memory} pages fournies en contexte`}
        </div>
      )}
      {(all ? cards : cards.slice(0, 3)).map(({ name }, index) => (
        <TraceAction key={index} action={actions ? { title: "Ouvrir la fiche", open: () => actions.card(index) } : undefined}
          className="flex min-h-5 items-center gap-1.5">
          <Check aria-hidden className="size-3.5 shrink-0" />
          <span>Fiche jointe · {name}</span>
        </TraceAction>
      ))}
      {cards.length > 3 && (
        <Button type="button" className="h-6 px-1 text-[11px]" variant="ghost" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Réduire" : `Voir les ${cards.length} fiches`}
        </Button>
      )}
    </div>
  );
  if (!actions) return null;
  return (
    <div className="space-y-2.5 border-t pt-2 text-xs">
      {!!changes.length && (
        <section className="space-y-1">
          <h4 className="flex items-center gap-1.5 font-medium text-foreground">
            <Layers3 aria-hidden className="size-3.5" />{turn.status === "applied" ? "Sur le canevas" : "Dans l’aperçu"}
          </h4>
          {(all ? changes : changes.slice(0, 4)).map(({ label, caption, target }, i) => (
            <TraceAction key={i} action={{ target, title: "Voir sur le canevas" }} className="flex-col py-0.5">
              <span>{label}</span>
              <span className="text-[11px] leading-4 text-muted-foreground">{caption}</span>
            </TraceAction>
          ))}
          {changes.length > 4 && (
            <Button type="button" className="h-6 px-1 text-[11px]" variant="ghost" aria-expanded={all}
              onClick={() => setAll(!all)}>
              {all ? "Réduire" : `Voir les ${changes.length} changements`}
            </Button>
          )}
        </section>
      )}
      {(!!cards.length || !!memory) && (
        <section className="space-y-1">
          <h4 className="flex items-center gap-1.5 font-medium text-foreground">
            <BookOpen aria-hidden className="size-3.5" />Références fournies à l’agent
          </h4>
          {!!memory && <p>{memory === 1 ? "1 page en contexte" : `${memory} pages en contexte`}</p>}
          {cards.map(({ name, kind }, index) => (
            <TraceAction key={index} action={{ title: "Ouvrir la fiche", open: () => actions.card(index) }}
              className="py-0.5">
              <span>{kind !== "story" && (kind === "character" ? "Personnage · " : "Style · ")}{name}</span>
            </TraceAction>
          ))}
        </section>
      )}
    </div>
  );
}
