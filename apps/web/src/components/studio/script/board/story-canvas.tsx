import { useLayoutEffect, useRef, useState, type SetStateAction } from "react";
import { X } from "lucide-react";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import { frameBeats, zoomCamera, type Camera, type Size } from "@/lib/comic/story/canvas";
import { beatTitle, cardBox, cardHeight, cardWidth } from "@/lib/comic/story/plan";
import { applyPreview } from "@/lib/comic/story/selection";
import { readLocalValue, writeLocalValue } from "@/lib/local-storage";
import { cn } from "@/lib/utils";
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
  const controls = useRef<HTMLDivElement>(null);
  const empty = !plan.beats.length;
  const scope = board.series ? "series" : "chapter";
  const { cameras } = board.author;
  const [saved] = useState(() => cameras.current[scope]);
  const manualFrame = useRef<{ id: number; size?: Size } | null>(saved ? { id: frame, size: saved.size } : null);
  const [snapping, setSnapping] = useState(() => readLocalValue(snappingKey) !== "off");
  const [camera, setCamera] = useState<Camera>(saved?.camera ?? { scale: 1, x: 0, y: 0 });
  useLayoutEffect(() => {
    if (empty) delete cameras.current[scope];
    else cameras.current[scope] = { camera, size };
  }, [cameras, scope, camera, size, empty]);
  function view(next: SetStateAction<Camera>) {
    manualFrame.current = { id: frame, size };
    setCamera(next);
  }
  const { drag, moved, moving, marquee, placement, setPlacement, place, start, update, finish, click, keyDown } =
    useStoryGestures({ board, canvas, size, camera, view, snapping });
  const beats = moving ? applyPreview(plan.beats, moving) : plan.beats;
  const ids = marquee?.ids ?? (moving?.patches.size ? new Set(moving.patches.keys()) : board.selectedIds);
  const origin = placement?.from ? plan.beats.find(b => b.id === placement.from) : undefined;
  const thread = placement?.from ? plan.threads.find(t => t.id === origin?.thread) : board.thread ?? plan.threads[0];
  const center = { x: size.width / 2, y: size.height / 2 };
  const zoom = (factor: number) => view(old => zoomCamera(old, factor, center));

  // Mesurer la zone libre à côté du volet sans changer les coordonnées du canevas.
  function visibleSize() {
    return controls.current?.clientWidth ? sizeOf(controls.current) : size;
  }

  useLayoutEffect(() => {
    const manual = manualFrame.current;
    if (empty || manual?.id !== frame) {
      manualFrame.current = null;
      setCamera(frameBeats(plan.beats, visibleSize()));
      return;
    }
    const previous = manual.size;
    manual.size = size;
    if (previous) setCamera(old => ({
      ...old, x: old.x + (size.width - previous.width) / 2, y: old.y + (size.height - previous.height) / 2,
    }));
  }, [size, frame, empty]);
  useLayoutEffect(() => {
    if (!selected || !board.panelOpen || !size.width || !size.height) return;
    const area = visibleSize();
    const drawer = area.height < size.height;
    if (!board.centerSelection && !drawer) return;
    // Sur téléphone, le volet du bas et la barre de zoom peuvent recouvrir toute la sélection.
    const cx = area.width / 2, cy = (area.height - (drawer ? 48 : 0)) / 2;
    setCamera(old => {
      const { width, height } = cardBox(selected);
      const x = selected.x + width / 2;
      const y = selected.y + height / 2;
      const offScreen = Math.abs(old.x + x * old.scale - cx) + width * old.scale / 2 > cx - 12 ||
        Math.abs(old.y + y * old.scale - cy) + height * old.scale / 2 > cy - 20;
      if (!offScreen && (!board.centerSelection || old.scale >= .64)) return old;
      const fit = Math.min((area.width - 40) / width, (area.height - 80) / height);
      const scale = Math.min(Math.max(old.scale, .85), Math.max(.12, fit));
      return { x: cx - x * scale, y: cy - y * scale, scale };
    });
  }, [selected?.id, size, board.centerSelection, board.panelOpen]);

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
            // Laisser la première carte à l’endroit du double-clic pendant l’ouverture de ses détails.
            if (empty) manualFrame.current = { id: frame };
            setPlacement(undefined);
            board.add(origin, type, { x: Math.round(placement.x - cardWidth / 2), y: Math.round(placement.y - cardHeight / 2) });
          }} />
      )}
      <div ref={controls} className={cn("pointer-events-none @container absolute inset-0 z-20 [&>div]:pointer-events-auto",
        board.panelOpen && "@max-[768px]/board:bottom-(--panel-height) @min-[768px]/board:right-(--panel-width)")}>
        {linking && (
          <div className="absolute inset-x-3 top-3 mx-auto flex w-fit max-w-[94%] items-center gap-2 rounded-lg border border-primary/40 bg-card px-3 py-1 shadow-md">
            <span className="truncate">Relier « {beatTitle(linking)} » à une carte ou cliquer dans le vide pour en créer une</span>
            <IconButton label="Annuler le lien" onClick={() => board.linkFrom(undefined)}><X /></IconButton>
          </div>
        )}
        {!empty && <CanvasTools board={board} scale={camera.scale} zoom={zoom} snapping={snapping}
          toggleSnapping={() => {
            writeLocalValue(snappingKey, snapping ? "off" : "on");
            setSnapping(!snapping);
          }} />}
        {!empty && <span className="absolute right-4 bottom-5 text-[11px] text-muted-foreground @max-[572px]:hidden">
          {plan.beats.length} carte{plan.beats.length > 1 && "s"} · {plan.links.length} lien{plan.links.length > 1 && "s"}
        </span>}
      </div>
    </>
  );
}
