import { BookOpen, Focus, Magnet, Minus, Plus, Search, SquareDashedMousePointer, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { arrange } from "@/lib/comic/story/plan";
import { IconButton } from "../../studio-controls";
import type { Board } from "./use-board";

type Props = {
  board: Board;
  scale: number;
  zoom: (factor: number) => void;
  snapping: boolean;
  toggleSnapping: () => void;
};

export function CanvasTools({ board, scale, zoom, snapping, toggleSnapping }: Props) {
  return (
    <div className="absolute bottom-3 left-3 z-10 flex items-center rounded-lg border bg-card p-0.5 shadow-sm">
      <IconButton label="Dézoomer" onClick={() => zoom(.8)}><Minus /></IconButton>
      <span className="w-12 text-center text-[11px] tabular-nums @max-[350px]:hidden">{Math.round(scale * 100)} %</span>
      <IconButton label="Zoomer" onClick={() => zoom(1.25)}><Plus /></IconButton>
      <IconButton label="Cadrer toute la trame" onClick={board.redraw}><Focus /></IconButton>
      <span className="mx-1 h-4 w-px bg-border" />
      <IconButton label="Sélection multiple" title="Sélection multiple · Maj + clic ou Maj + glisser dans le vide"
        aria-pressed={board.selecting} onClick={() => {
          board.linkFrom(undefined);
          board.setSelecting(!board.selecting);
        }}><SquareDashedMousePointer /></IconButton>
      <IconButton label="Repères intelligents" title="Repères intelligents · Maintiens Alt ou Option pour les suspendre"
        aria-pressed={snapping} onClick={toggleSnapping}><Magnet /></IconButton>
      <IconButton label="Ranger les cartes par fil" onClick={() => { board.change(arrange); board.redraw(); }}><Workflow /></IconButton>
      <IconButton label="Rechercher une carte" aria-pressed={board.searching} onClick={board.search}><Search /></IconButton>
      <Button size="sm" variant="ghost" className="cursor-pointer rounded-md aria-pressed:bg-accent aria-pressed:text-primary @max-[444px]:w-8"
        aria-pressed={!!board.trail.length} aria-label="Suivre le fil" title="Suivre le fil"
        onClick={() => board.trail.length ? board.focus(board.selected?.id) : board.read()}>
        <BookOpen /><span className="@max-[444px]:hidden">Suivre le fil</span>
      </Button>
    </div>
  );
}
