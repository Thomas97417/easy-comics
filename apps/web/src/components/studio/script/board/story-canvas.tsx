import { useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import { frameBeats, zoomCamera, type Camera } from "@/lib/comic/story/canvas";
import { beatTitle, cardBox, cardHeight, cardWidth } from "@/lib/comic/story/plan";
import { applyPreview } from "@/lib/comic/story/selection";
import { readLocalValue, writeLocalValue } from "@/lib/local-storage";
import { CanvasGuides } from "../../canvas-guides";
import { IconButton } from "../../studio-controls";
import { CanvasTools } from "./canvas-tools";
import { CardTypeMenu } from "./card-type-menu";
import { SelectionOverlay } from "./card-selection";
import { Starter } from "./starter";
import { StoryMap } from "./story-map";
import type { Board } from "./use-board";
import { useStoryGestures } from "./use-story-gestures";

const snappingKey = "trame:story:smart-guides";
const sizeOf = (element: HTMLDivElement) => ({ width: element.clientWidth, height: element.clientHeight });

export function StoryCanvas({ board }: { board: Board }) {
  const { plan, selected, linking, frame } = board;
  const [canvas, size] = useResizeMeasurement(sizeOf, { width: 0, height: 0 });
  const empty = !plan.beats.length;
  const placedFirst = useRef(false);
  const [snapping, setSnapping] = useState(() => readLocalValue(snappingKey) !== "off");
  const [camera, view] = useState<Camera>({ scale: 1, x: 0, y: 0 });
  const { drag, moved, moving, marquee, placement, setPlacement, place, start, update, finish, click, keyDown } =
    useStoryGestures({ board, canvas, size, camera, view, snapping });
  const beats = moving ? applyPreview(plan.beats, moving) : plan.beats;
  const ids = marquee?.ids ?? (moving?.patches.size ? new Set(moving.patches.keys()) : board.selectedIds);
  const origin = placement?.from ? plan.beats.find(b => b.id === placement.from) : undefined;
  const thread = placement?.from ? plan.threads.find(t => t.id === origin?.thread) : board.thread ?? plan.threads[0];
  const center = { x: size.width / 2, y: size.height / 2 };
  const zoom = (factor: number) => view(old => zoomCamera(old, factor, center));

  // Ne pas recentrer une première carte que l’auteur vient de placer lui-même.
  useLayoutEffect(() => {
    if (!placedFirst.current) view(frameBeats(plan.beats, size));
    placedFirst.current = false;
  }, [size, frame, empty]);
  useLayoutEffect(() => {
    if (!board.centerSelection || !selected || !size.width || !size.height) return;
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
  }, [selected?.id, size, board.centerSelection]);

  return (
    <>
      <div ref={canvas} role="group" aria-label="Trame narrative" tabIndex={-1} className="absolute inset-0 overflow-hidden select-none"
        style={empty ? undefined : { cursor: linking || board.selecting ? "crosshair" : "grab", touchAction: "none" }}
        onPointerDown={empty ? undefined : e => start(e)} onPointerMove={update} onPointerUp={finish} onPointerCancel={finish}
        onLostPointerCapture={finish} onKeyDown={keyDown}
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
          <StoryMap board={board} beats={beats} ids={ids} moving={moving} sweeping={!!marquee}
            drag={start} pulling={placement && origin ? { ...placement, from: origin } : undefined} click={click} />
        </div>}
        <SelectionOverlay beats={beats} ids={ids} camera={camera} marquee={marquee} />
        {moving && <CanvasGuides guides={moving.guides} scale={camera.scale} origin={camera} />}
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
      {!empty && <CanvasTools board={board} scale={camera.scale} zoom={zoom} snapping={snapping}
        toggleSnapping={() => {
          writeLocalValue(snappingKey, snapping ? "off" : "on");
          setSnapping(!snapping);
        }} />}
    </>
  );
}
