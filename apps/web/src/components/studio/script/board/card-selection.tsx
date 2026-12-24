import { SquareDashedMousePointer, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { unionBounds } from "@/lib/comic/geometry";
import type { Camera } from "@/lib/comic/story/canvas";
import { beatTitle, cardBox, type Beat } from "@/lib/comic/story/plan";
import type { Marquee } from "@/lib/comic/story/selection";
import { cn } from "@/lib/utils";
import { IconButton } from "../../studio-controls";
import { colors } from "./palette";
import type { Board } from "./use-board";

type Props = { beats: Beat[]; ids: ReadonlySet<string>; camera: Camera; marquee?: Marquee };

export function SelectionOverlay({ beats, ids, camera, marquee }: Props) {
  if (!marquee && ids.size < 2) return null;
  const cards = beats.filter(beat => ids.has(beat.id));
  if (!marquee && cards.length < 2) return null;
  const box = marquee?.box ?? unionBounds(cards.map(cardBox));
  const { scale, x, y } = camera;
  return (
    <div aria-hidden="true" data-selection={marquee ? "rectangle" : "cards"}
      className={cn("pointer-events-none absolute z-10",
        marquee ? "border border-primary bg-primary/10" : "rounded-xl outline-1 outline-offset-6 outline-dashed outline-primary/75")}
      style={{ left: x + box.x * scale, top: y + box.y * scale, width: box.width * scale, height: box.height * scale }} />
  );
}

export function SelectionDetails({ board }: { board: Board }) {
  const { selection, plan } = board;
  const count = selection.length;
  return (
    <>
      <div className="flex items-center gap-2">
        <SquareDashedMousePointer className="size-4 text-primary" />
        <h3 aria-live="polite" className="flex-1 text-sm font-semibold">
          {count > 1 ? count + " cartes sélectionnées" : count === 1 ? "1 carte sélectionnée" : "Sélection multiple"}
        </h3>
        <IconButton label="Quitter la sélection multiple" onClick={() => board.focus()}><X /></IconButton>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {board.selecting ? "Touche les cartes ou trace un rectangle dans le vide." : "Maj + clic ajoute ou retire une carte."}
        {" "}Fais glisser une carte sélectionnée pour déplacer l’ensemble.
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" className="cursor-pointer rounded-md" disabled={count === plan.beats.length}
          onClick={board.selectAll}>Tout sélectionner</Button>
        <Button size="sm" variant="ghost" className="cursor-pointer rounded-md" disabled={!count}
          onClick={() => board.selectCards(new Set())}>Tout désélectionner</Button>
      </div>
      <div className="space-y-1">
        {selection.map(beat => (
          <div key={beat.id} className="flex items-center gap-2 rounded-md border py-1 pr-1 pl-2.5">
            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: colors[plan.threads.find(t => t.id === beat.thread)!.color] }} />
            <button type="button" className="flex-1 cursor-pointer truncate text-left font-medium hover:text-primary"
              onClick={() => board.focus(beat.id)}>{beatTitle(beat)}</button>
            <IconButton size="icon-sm" label={`Retirer de la sélection · ${beatTitle(beat)}`}
              onClick={() => board.toggleCard(beat.id)}><X /></IconButton>
          </div>
        ))}
      </div>
    </>
  );
}
