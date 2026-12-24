import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { BookOpen, Focus, Minus, Plus, Search, Workflow, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import { canvasPoint, frameBeats, zoomCamera, type Camera } from "@/lib/comic/story/canvas";
import { arrange, beatTitle, cardHeight, cardWidth, type Beat } from "@/lib/comic/story/plan";
import { IconButton } from "../../studio-controls";
import { CardTypeMenu } from "./card-type-menu";
import { StoryMap } from "./story-map";
import type { Board } from "./use-board";

type Drag = { x: number; y: number; beat?: Beat; port?: boolean; camera: Camera; pointer: number };
const sizeOf = (element: HTMLDivElement) => ({ width: element.clientWidth, height: element.clientHeight });

export function StoryCanvas({ board }: { board: Board }) {
  const { plan, selected, linking, frame } = board;
  const [canvas, size] = useResizeMeasurement(sizeOf, { width: 0, height: 0 });
  const drag = useRef<Drag | null>(null);
  const moved = useRef(false);
  const [moving, move] = useState<Beat>();
  const [pulling, pull] = useState<{ from: Beat; x: number; y: number; dropped?: boolean }>();
  const origin = pulling?.dropped && plan.beats.find(b => b.id === pulling.from.id);
  const [camera, view] = useState<Camera>({ scale: 1, x: 0, y: 0 });
  const center = { x: size.width / 2, y: size.height / 2 };
  const zoom = (factor: number) => view(old => zoomCamera(old, factor, center));

  function extend(from: Beat, event: Pick<MouseEvent, "clientX" | "clientY">, dropped = false) {
    if (dropped) board.linkFrom(undefined);
    pull({ from, ...canvasPoint(camera, canvas.current!.getBoundingClientRect(), event), dropped });
  }

  // Une modification de texte ou un déplacement ne doit pas recadrer le document.
  useLayoutEffect(() => { view(frameBeats(plan.beats, size)); }, [size, frame]);
  useLayoutEffect(() => {
    if (!selected) return;
    view(old => {
      const x = selected.x + cardWidth / 2;
      const y = selected.y + cardHeight / 2;
      const offScreen = Math.abs(old.x + x * old.scale - center.x) + cardWidth * old.scale / 2 > center.x - 12 ||
        Math.abs(old.y + y * old.scale - center.y) + cardHeight * old.scale / 2 > center.y - 20;
      if (!offScreen && old.scale >= .64) return old;
      const scale = Math.max(old.scale, .85);
      return { x: center.x - x * scale, y: center.y - y * scale, scale };
    });
  }, [selected?.id, size]);

  function start(event: PointerEvent, beat?: Beat, port = false) {
    event.stopPropagation();
    if (event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    moved.current = false;
    drag.current = { x: event.clientX, y: event.clientY, beat, port, camera, pointer: event.pointerId };
  }
  function update(event: PointerEvent) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!moved.current && Math.hypot(dx, dy) < 4) return;
    moved.current = true;
    if (!d.beat) return view({ ...d.camera, x: d.camera.x + dx, y: d.camera.y + dy });
    if (d.port) {
      extend(d.beat, event);
    } else {
      move({ ...d.beat, x: Math.round(d.beat.x + dx / camera.scale), y: Math.round(d.beat.y + dy / camera.scale) });
    }
  }
  function finish(event: PointerEvent) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    drag.current = null;
    move(undefined);
    pull(undefined);
    if (event.type === "pointercancel" || !moved.current || !d.beat) return;
    if (d.port) {
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      if (!hit || !canvas.current?.contains(hit)) return;
      const target = hit.closest<HTMLElement>("[data-beat]")?.dataset.beat;
      if (target) board.select(target, d.beat);
      else extend(d.beat, event, true);
    } else {
      board.patch(d.beat.id, {
        x: Math.round(d.beat.x + (event.clientX - d.x) / camera.scale),
        y: Math.round(d.beat.y + (event.clientY - d.y) / camera.scale),
      });
    }
  }
  return (
    <>
      <div ref={canvas} role="group" aria-label="Trame narrative" className="absolute inset-0 touch-none overflow-hidden select-none"
        style={{ cursor: linking ? "crosshair" : "grab" }}
        onPointerDown={e => start(e)} onPointerMove={update} onPointerUp={finish} onPointerCancel={finish}
        onClick={e => {
          if (moved.current || (e.target as Element).closest("button")) return;
          if (linking) extend(linking, e, true);
          else board.focus();
        }}
        onWheel={e => {
          const box = e.currentTarget.getBoundingClientRect();
          view(prev => zoomCamera(prev, Math.exp(-e.deltaY * .002), { x: e.clientX - box.left, y: e.clientY - box.top }));
        }}>
        <div className="absolute top-0 left-0 origin-top-left"
          style={{ transform: `translate(${camera.x}px,${camera.y}px) scale(${camera.scale})` }}>
          <StoryMap board={board} beats={moving ? plan.beats.map(b => b.id === moving.id ? moving : b) : plan.beats}
            drag={start} pulling={pulling?.dropped && !origin ? undefined : pulling} click={(id, port) => {
              if (moved.current) { moved.current = false; return; }
              if (port && !linking) { board.focus(id); board.linkFrom(id); }
              else board.select(id);
            }} />
        </div>
      </div>
      {origin && pulling && (
        <CardTypeMenu point={{ x: camera.x + pulling.x * camera.scale, y: camera.y + pulling.y * camera.scale }}
          thread={plan.threads.find(t => t.id === origin.thread)!} dismiss={() => pull(undefined)}
          choose={type => {
            pull(undefined);
            board.add(origin, type, { x: Math.round(pulling.x - cardWidth / 2), y: Math.round(pulling.y - cardHeight / 2) });
          }} />
      )}
      {linking && (
        <div className="absolute inset-x-3 top-3 z-20 mx-auto flex w-fit max-w-[94%] items-center gap-2 rounded-lg border border-primary/40 bg-card px-3 py-1 shadow-md">
          <span className="truncate">Relier « {beatTitle(linking)} » à une carte ou cliquer dans le vide pour en créer une</span>
          <IconButton label="Annuler le lien" onClick={() => board.linkFrom(undefined)}><X /></IconButton>
        </div>
      )}
      <div className="absolute bottom-3 left-3 z-10 flex items-center rounded-lg border bg-card p-0.5 shadow-sm">
        <IconButton label="Dézoomer" onClick={() => zoom(.8)}><Minus /></IconButton>
        <span className="w-12 text-center text-[11px] tabular-nums">{Math.round(camera.scale * 100)} %</span>
        <IconButton label="Zoomer" onClick={() => zoom(1.25)}><Plus /></IconButton>
        <IconButton label="Cadrer toute la trame" onClick={board.redraw}><Focus /></IconButton>
        <span className="mx-1 h-4 w-px bg-border" />
        <IconButton label="Ranger les cartes par fil" onClick={() => { board.change(arrange); board.redraw(); }}><Workflow /></IconButton>
        <IconButton label="Rechercher une carte" aria-pressed={board.searching} onClick={board.search}><Search /></IconButton>
        <Button size="sm" variant="ghost" className="cursor-pointer rounded-md aria-pressed:bg-accent aria-pressed:text-primary @max-[414px]:w-8"
          aria-pressed={!!board.trail.length} aria-label="Suivre le fil" title="Suivre le fil"
          onClick={() => board.trail.length ? board.focus(selected?.id) : board.read()}>
          <BookOpen /><span className="@max-[414px]:hidden">Suivre le fil</span>
        </Button>
      </div>
    </>
  );
}
