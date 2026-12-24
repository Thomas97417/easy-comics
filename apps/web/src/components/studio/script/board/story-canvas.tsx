import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { BookOpen, Focus, Minus, Plus, Search, Workflow, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import type { Point, ResizeHandle } from "@/lib/comic/geometry";
import { canvasPoint, frameBeats, transformCard, zoomCamera, type Camera } from "@/lib/comic/story/canvas";
import { arrange, beatTitle, cardBox, cardHeight, cardWidth, type Beat } from "@/lib/comic/story/plan";
import { IconButton } from "../../studio-controls";
import { CardTypeMenu } from "./card-type-menu";
import { Starter } from "./starter";
import { StoryMap } from "./story-map";
import type { Board } from "./use-board";

type Drag = Point & { beat?: Beat; action?: "link" | ResizeHandle; camera: Camera; pointer: number };
const sizeOf = (element: HTMLDivElement) => ({ width: element.clientWidth, height: element.clientHeight });

export function StoryCanvas({ board }: { board: Board }) {
  const { plan, selected, linking, frame } = board;
  const [canvas, size] = useResizeMeasurement(sizeOf, { width: 0, height: 0 });
  const drag = useRef<Drag | null>(null);
  const moved = useRef(false);
  const empty = !plan.beats.length;
  const placedFirst = useRef(false);
  const [moving, move] = useState<Beat>();
  const [placement, setPlacement] = useState<Point & { from?: string; choosing: boolean }>();
  const origin = placement?.from ? plan.beats.find(b => b.id === placement.from) : undefined;
  const thread = placement?.from ? plan.threads.find(t => t.id === origin?.thread) : board.thread ?? plan.threads[0];
  const [camera, view] = useState<Camera>({ scale: 1, x: 0, y: 0 });
  const center = { x: size.width / 2, y: size.height / 2 };
  const zoom = (factor: number) => view(old => zoomCamera(old, factor, center));

  function place(event: Pick<MouseEvent, "clientX" | "clientY">, from?: Beat, choosing = true) {
    if (choosing) board.linkFrom(undefined);
    setPlacement({ ...canvasPoint(camera, canvas.current!.getBoundingClientRect(), event), from: from?.id, choosing });
  }

  // Ne pas recentrer une première carte que l’auteur vient de placer lui-même.
  useLayoutEffect(() => {
    if (!placedFirst.current) view(frameBeats(plan.beats, size));
    placedFirst.current = false;
  }, [size, frame, empty]);
  useLayoutEffect(() => {
    if (!selected || !size.width || !size.height) return;
    view(old => {
      const { width, height } = cardBox(selected);
      const x = selected.x + width / 2;
      const y = selected.y + height / 2;
      const offScreen = Math.abs(old.x + x * old.scale - center.x) + width * old.scale / 2 > center.x - 12 ||
        Math.abs(old.y + y * old.scale - center.y) + height * old.scale / 2 > center.y - 20;
      if (!offScreen && old.scale >= .64) return old;
      const fit = Math.min((size.width - 40) / width, (size.height - 80) / height);
      const scale = Math.min(Math.max(old.scale, .85), Math.max(.12, fit));
      return { x: center.x - x * scale, y: center.y - y * scale, scale };
    });
  }, [selected?.id, size]);

  function start(event: PointerEvent, beat?: Beat, action?: Drag["action"]) {
    event.stopPropagation();
    if (event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    moved.current = false;
    drag.current = { x: event.clientX, y: event.clientY, beat, action, camera, pointer: event.pointerId };
  }
  function update(event: PointerEvent) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!moved.current && Math.hypot(dx, dy) < 4) return;
    moved.current = true;
    if (!d.beat) return view({ ...d.camera, x: d.camera.x + dx, y: d.camera.y + dy });
    if (d.action === "link") {
      place(event, d.beat, false);
    } else {
      const delta = { x: dx / d.camera.scale, y: dy / d.camera.scale };
      move({ ...d.beat, ...transformCard(d.beat, delta, d.action) });
    }
  }
  function finish(event: PointerEvent) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    drag.current = null;
    move(undefined);
    setPlacement(undefined);
    if (event.type === "pointercancel" || !moved.current || !d.beat) return;
    if (d.action === "link") {
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      if (!hit || !canvas.current?.contains(hit)) return;
      const target = hit.closest<HTMLElement>("[data-beat]")?.dataset.beat;
      if (target) board.select(target, d.beat);
      else place(event, d.beat);
    } else {
      const delta = { x: (event.clientX - d.x) / d.camera.scale, y: (event.clientY - d.y) / d.camera.scale };
      const patch = transformCard(d.beat, delta, d.action);
      const box = cardBox(d.beat);
      if (patch.x !== box.x || patch.y !== box.y ||
        ("width" in patch && (patch.width !== box.width || patch.height !== box.height))) board.patch(d.beat.id, patch);
    }
  }
  return (
    <>
      <div ref={canvas} role="group" aria-label="Trame narrative" className="absolute inset-0 overflow-hidden select-none"
        style={empty ? undefined : { cursor: linking ? "crosshair" : "grab", touchAction: "none" }}
        onPointerDown={empty ? undefined : e => start(e)} onPointerMove={update} onPointerUp={finish} onPointerCancel={finish}
        onClick={e => {
          if (empty || moved.current || (e.target as Element).closest("[data-beat], button")) return;
          if (linking) place(e, linking);
          else board.focus();
        }}
        onDoubleClick={e => {
          if (linking || placement || (!empty && moved.current) || (e.target as Element).closest("[data-beat], button, svg, h3, p")) return;
          place(e);
        }}
        onWheel={e => {
          if (empty || drag.current) return;
          const box = e.currentTarget.getBoundingClientRect();
          view(prev => zoomCamera(prev, Math.exp(-e.deltaY * .002), { x: e.clientX - box.left, y: e.clientY - box.top }));
        }}>
        {empty ? <Starter board={board} /> : <div className="absolute top-0 left-0 origin-top-left"
          style={{ transform: `translate(${camera.x}px,${camera.y}px) scale(${camera.scale})` }}>
          <StoryMap board={board} beats={moving ? plan.beats.map(b => b.id === moving.id ? moving : b) : plan.beats}
            drag={start} pulling={placement && origin ? { ...placement, from: origin } : undefined} click={(id, port) => {
              if (moved.current) { moved.current = false; return; }
              if (port && !linking) { board.focus(id); board.linkFrom(id); }
              else board.select(id);
            }} />
        </div>}
      </div>
      {placement?.choosing && thread && (
        <CardTypeMenu point={{ x: camera.x + placement.x * camera.scale, y: camera.y + placement.y * camera.scale }}
          thread={thread} dismiss={() => setPlacement(undefined)}
          choose={type => {
            placedFirst.current = empty;
            setPlacement(undefined);
            board.add(origin, type, { x: Math.round(placement.x - cardWidth / 2), y: Math.round(placement.y - cardHeight / 2) });
          }} />
      )}
      {linking && (
        <div className="absolute inset-x-3 top-3 z-20 mx-auto flex w-fit max-w-[94%] items-center gap-2 rounded-lg border border-primary/40 bg-card px-3 py-1 shadow-md">
          <span className="truncate">Relier « {beatTitle(linking)} » à une carte ou cliquer dans le vide pour en créer une</span>
          <IconButton label="Annuler le lien" onClick={() => board.linkFrom(undefined)}><X /></IconButton>
        </div>
      )}
      {!empty && <div className="absolute bottom-3 left-3 z-10 flex items-center rounded-lg border bg-card p-0.5 shadow-sm">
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
      </div>}
    </>
  );
}
