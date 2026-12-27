import { clamp } from "../geometry";
import { relatedDirection, through } from "../panel-lines";
import { cutIntersection, cutPolygons, cuts, type Cut } from "../panel-shapes";
import type { AgentCommand } from "./commands";

export type PanelCut = Extract<AgentCommand, { tool: "cutPanel" }>;
type Size = { width: number; height: number };
type Line = NonNullable<PanelCut["cuts"]>[number];

export const cutPresets = {
  cuts,
  groupAfterCut: true,
  examples: [
    { columns: 3, gap: 16, newIds: ["milieu", "droite"] },
    { columns: 2, rows: 2, gap: 12, newIds: ["basGauche", "hautDroit", "basDroit"] },
    { columns: 2, cuts: [{ perpendicularTo: 1, through: { x: .75, y: .5 }, toStop: 1 }],
      gap: 15, newIds: ["hautDroit", "basDroit"] },
    { cuts: [
      { from: { x: .42, y: 0 }, to: { x: .22, y: 1 } },
      { through: { x: .68, y: .5 }, parallelTo: 1 },
    ], gap: 12, newIds: ["milieu", "droite"] },
  ] satisfies Omit<PanelCut, "tool" | "id" | "pageId">[],
};

export function newFrameIds(command: PanelCut) {
  return command.newIds ?? [command.secondId!];
}

export function cutGroupId(command: PanelCut) {
  if (command.groupAfterCut === false) return;
  return command.groupId ?? ":cut-group:" + newFrameIds(command)[0];
}

// Equal *visible* widths, accounting for half a gutter on the outside pieces.
function divisions(count: number, span: number, gap: number, vertical: boolean): Cut[] {
  return Array.from({ length: count - 1 }, (_, index) => {
    const t = ((index + 1) * (span + gap) / count - gap / 2) / span;
    return vertical
      ? { from: { x: t, y: 0 }, to: { x: t, y: 1 }, gap }
      : { from: { x: 1, y: t }, to: { x: 0, y: t }, gap };
  });
}

// References are one-based in the plan. A stop is valid only on the visible
// segment of an earlier divider, never its extension past another junction.
function resolveLine(frame: Size, previous: Cut[], line: Line, gap: number): Cut | undefined {
  const { through: point, parallelTo, perpendicularTo, fromStop, toStop } = line;
  const reference = previous[(parallelTo ?? perpendicularTo ?? 0) - 1];
  if (point && !reference) return;
  const { from, to } = point
    ? through(point, relatedDirection(reference, frame, !!perpendicularTo))
    : { from: line.from!, to: line.to! };
  function stop(index: number | undefined, fallback: number) {
    if (!index) return fallback;
    const edge = previous[index - 1];
    return edge && cutIntersection(from, to, edge.from, edge.to);
  }
  const a = stop(fromStop, 0), b = stop(toStop, 1);
  if (a === undefined || b === undefined || a >= b) return;
  const at = (t: number) => ({
    x: clamp(from.x + t * (to.x - from.x), 0, 1),
    y: clamp(from.y + t * (to.y - from.y), 0, 1),
  });
  return { from: fromStop ? at(a) : from, to: toStop ? at(b) : to, gap };
}

export function resolveCuts(frame: Size, command: PanelCut): Cut[] {
  const { gap, columns = 1, rows = 1, cuts = [], from, to } = command;
  if (from && to) return [{ from, to, gap }];
  const count = newFrameIds(command).length + 1;
  // A non-rectangular outline may leave some cells of the grid empty.
  if (columns + rows - 1 + cuts.length > count ||
    frame.width <= (columns - 1) * gap || frame.height <= (rows - 1) * gap) return [];
  const lines = [
    ...divisions(columns, frame.width, gap, true),
    ...divisions(rows, frame.height, gap, false),
  ];
  for (const spec of cuts) {
    const line = resolveLine(frame, lines, spec, gap);
    if (!line) return [];
    lines.push(line);
  }
  return lines;
}

export function cutParts(frame: Size, command: PanelCut, splits?: number[][]) {
  const lines = resolveCuts(frame, command);
  if (!lines.length) return [];
  const parts = cutPolygons(frame, lines, splits);
  return parts.length === newFrameIds(command).length + 1 ? parts : [];
}

// Visual adjustments can shift a free line but must keep every alias attached
// to the same branch, including downstream T-junctions and relative angles.
export function reviseDivider(frame: Size, command: PanelCut, index: number, { from, to }: Pick<Cut, "from" | "to">) {
  const line = command.cuts?.[index] ?? (index === 0 && command.secondId ? command : undefined);
  // Older or unspecified cuts keep their original coordinates.
  if (command.fixed !== false || !line?.from || !line.to) return;
  for (const key of ["x", "y"] as const) {
    const span = line.from[key] - line.to[key];
    if (Math.abs(span) === 1 ? line.from[key] !== from[key] || line.to[key] !== to[key]
      : Math.sign(span) !== Math.sign(from[key] - to[key])) return;
  }
  const revised = command.cuts
    ? { ...command, cuts: command.cuts.map((item, i) => i === index ? { ...item, from, to } : item) }
    : { ...command, from, to };
  const before: number[][] = [], after: number[][] = [];
  if (!cutParts(frame, command, before).length || !cutParts(frame, revised, after).length) return;
  if (JSON.stringify(before) === JSON.stringify(after)) return revised;
}
