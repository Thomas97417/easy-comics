import { useContext, useId, type MouseEvent, type PointerEvent } from "react";
import { Link2, Plus } from "lucide-react";
import type { ResizeHandle } from "@/lib/comic/geometry";
import { wire, wireLabel } from "@/lib/comic/story/canvas";
import { wireLabelCovered } from "@/lib/comic/story/guides";
import { beatTitle, cardBox, type Beat } from "@/lib/comic/story/plan";
import type { CardPreview } from "@/lib/comic/story/selection";
import { cn } from "@/lib/utils";
import { CardContent } from "../content/card-content";
import { ChapterJump } from "../use-chapter-navigation";
import { CardCorners } from "./card-size";
import { colors, symbols } from "./palette";
import { Progress } from "./progress";
import type { Board } from "./use-board";

type Props = {
  board: Board;
  beats: Beat[];
  ids: ReadonlySet<string>;
  sweeping: boolean;
  moving?: CardPreview;
  drag: (event: PointerEvent, beat: Beat, action?: "link" | ResizeHandle) => void;
  click: (event: MouseEvent, id: string, port?: boolean) => void;
  pulling?: { from: Beat; x: number; y: number };
};

export function StoryMap({ board, beats, ids, sweeping, moving, drag, click, pulling }: Props) {
  const marker = useId();
  const jump = useContext(ChapterJump);
  const { plan, thread, selected, linking, editor, trail } = board;
  const byId = new Map(beats.map(b => [b.id, b]));
  const connected = new Set(plan.links.flatMap(l => ids.has(l.from) ? [l.to] : ids.has(l.to) ? [l.from] : []));
  const threads = new Map(plan.threads.map(t => [t.id, t]));
  const directions = new Set(plan.links.map(l => JSON.stringify([l.from, l.to])));
  const source = pulling && cardBox(pulling.from);

  return (
    <>
      <svg aria-hidden="true" width="1" height="1" className="pointer-events-none absolute overflow-visible">
        <defs>
          <marker id={marker} viewBox="0 0 10 10" refX="10" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0 10 5 0 10Z" fill="context-stroke" />
          </marker>
        </defs>
        {plan.links.map(link => {
          const a = byId.get(link.from);
          const b = byId.get(link.to);
          if (!a || !b) return null;
          const { path, x, y, labelFits } = wire(a, b, directions.has(JSON.stringify([b.id, a.id])));
          const color = colors[threads.get(a.thread)!.color];
          const followed = trail.some((id, i) => id === b.id && trail[i - 1] === a.id);
          const hot = followed || ids.has(a.id) || ids.has(b.id);
          const dim = (ids.size > 0 && !hot) || (thread && a.thread !== thread.id && b.thread !== thread.id);
          const label = labelFits && (hot || link.relation !== "Puis") && (!moving || !wireLabelCovered(x, y, moving.guides));
          return (
            <g key={JSON.stringify([link.from, link.to])} opacity={dim ? .22 : 1}>
              <path d={path} fill="none" stroke={color} strokeWidth={followed ? 5 : hot ? 3 : 2}
                strokeDasharray={link.relation === "En parallèle" ? "6 5" : undefined} markerEnd={`url(#${marker})`} />
              {label && (
                <g transform={`translate(${x} ${y})`}>
                  <rect x={-wireLabel.width / 2} y={-wireLabel.height / 2} {...wireLabel} rx="10" className="fill-card" stroke={color} strokeOpacity=".65" />
                  <text textAnchor="middle" y="3.5" className="fill-foreground text-[10px] font-medium">{link.relation}</text>
                </g>
              )}
            </g>
          );
        })}
        {pulling && source && (
          <path fill="none" stroke="var(--primary)" strokeWidth="2.5" strokeDasharray="5 4"
            d={`M${source.x + source.width} ${source.y + source.height / 2} Q${pulling.x} ${source.y + source.height / 2} ${pulling.x} ${pulling.y}`} />
        )}
      </svg>
      {beats.map(beat => {
        const strand = threads.get(beat.thread)!;
        const color = colors[strand.color];
        const Icon = symbols[beat.type];
        const page = editor.comic.pages.find(p => p.id === beat.pageId);
        const anchor = board.series ? beat.chapter && "Ch. " + beat.chapter : page?.name;
        const chapter = board.series && jump && !linking && !board.selecting ? beat.chapter : undefined;
        const status = board.progress(beat);
        const active = ids.has(beat.id);
        const dragging = moving?.patches.has(beat.id);
        const { width, height } = cardBox(beat);
        const compact = !!beat.character || width < 205;
        const dim = !linking && !pulling && !active && !dragging && !trail.includes(beat.id) && (thread && thread.id !== beat.thread ||
          ids.size > 0 && !connected.has(beat.id));
        return (
          <div key={beat.id} data-beat={beat.id} className={cn("group absolute transition-opacity",
            dim && "opacity-45 hover:opacity-100", active && "z-10", dragging && "z-20")}
            style={{ left: beat.x, top: beat.y, width, height }}>
            <button type="button" aria-label={`Carte · ${beatTitle(beat)}`} aria-pressed={active}
              aria-description={[anchor, status].filter(Boolean).join(" · ")}
              title={chapter ? `Double-cliquer pour ouvrir le chapitre ${chapter}` : undefined}
              onDoubleClick={event => {
                if (!chapter || event.shiftKey || event.metaKey || event.ctrlKey) return;
                event.stopPropagation();
                jump?.(chapter);
              }}
              onPointerDown={event => drag(event, beat)} onClick={event => click(event, beat.id)}
              className={cn("flex size-full touch-none flex-col rounded-xl border bg-card px-3.5 py-3 text-left shadow-md outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary",
                linking || pulling ? "cursor-crosshair hover:ring-2 hover:ring-primary" :
                  board.selecting && !active ? "cursor-cell" : "cursor-grab hover:border-muted-foreground active:cursor-grabbing")}
              style={{ borderColor: active ? color : undefined,
                boxShadow: active ? `0 0 0 3px ${color}36, 0 10px 24px #0002` : undefined,
                backgroundImage: `linear-gradient(125deg, ${color}16, transparent 70%)` }}>
              <span className="flex w-full shrink-0 items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <Icon className="size-3.5 shrink-0" style={{ color }} /> {beat.type}
                <span className="ml-auto max-w-24 truncate">{anchor || (beat.pageId ? "À replacer" : "")}</span>
                {compact && <Progress status={status} compact />}
              </span>
              <strong className="mt-1.5 w-full truncate text-sm font-semibold">{beat.title || "Sans titre"}</strong>
              <span className="mt-0.5 line-clamp-2 w-full text-xs leading-4 whitespace-pre-line wrap-anywhere text-muted-foreground"
                style={{ WebkitLineClamp: Math.max(1, Math.floor((height - 92) / 16)) }}>
                {beat.body ? <CardContent body={beat.body} compact /> : page?.scene || "Développer cette piste…"}
              </span>
              <span className="mt-auto flex w-full items-center gap-1.5 truncate text-[10px] font-medium">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <span className="mr-auto truncate">{strand.name}</span>
                {!compact && <Progress status={status} />}
                {beat.character && <span className="ml-auto truncate text-muted-foreground">{beat.character}</span>}
              </span>
            </button>
            {active && selected?.id === beat.id && !board.selecting && !sweeping && !linking && !pulling && !trail.length && (
              <CardCorners beat={beat} original={selected} color={color} drag={drag} />
            )}
            <button type="button" title="Tirer vers une carte pour les relier ou dans le vide pour en créer une" aria-label={`Relier · ${beatTitle(beat)}`}
              onPointerDown={event => drag(event, beat, "link")} onClick={event => click(event, beat.id, true)}
              className="absolute top-1/2 -right-3 flex size-6 -translate-y-1/2 cursor-crosshair touch-none items-center justify-center rounded-full bg-card">
              <span className="grid size-3 place-items-center rounded-full border-2 border-card transition-all group-hover:size-6 group-focus-within:size-6"
                style={{ backgroundColor: color }}>
                {linking?.id === beat.id ? <Link2 className="size-3 text-black" /> :
                  <Plus className="hidden size-3.5 text-black group-hover:block group-focus-within:block" />}
              </span>
            </button>
          </div>
        );
      })}
    </>
  );
}
