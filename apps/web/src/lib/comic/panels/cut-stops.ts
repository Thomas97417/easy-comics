import { clamp } from "../geometry";
import { snapDistanceInPixels } from "../smart-guides/targets";
import { extendCut, type CutLine } from "./cut-guides";
import { cutIntersection } from "./geometry";

function intersection(line: CutLine, other: CutLine) {
  const edge = extendCut(other);
  return cutIntersection(line.from, line.to, edge.from, edge.to);
}

function at({ from, to }: CutLine, t: number) {
  return {
    x: clamp(from.x + t * (to.x - from.x), 0, 1),
    y: clamp(from.y + t * (to.y - from.y), 0, 1),
  };
}

// A short stroke reaches the next divider on either end. Crossing a divider
// deliberately includes the region beyond it. Only earlier, visible spans count.
function stopAtDividers(line: CutLine, previous: CutLine[], screenLength?: number) {
  const tolerance = screenLength ? Math.min(0.45, snapDistanceInPixels / screenLength) : 1e-8;
  let start = -Infinity, end = Infinity;
  const result: CutLine = { from: line.from, to: line.to };
  previous.forEach((other, index) => {
    const t = intersection(line, other);
    if (t === undefined) return;
    if (t <= tolerance && t > start) {
      start = t;
      result.from = at(line, t);
      result.fromStop = index;
    }
    if (t >= 1 - tolerance && t < end) {
      end = t;
      result.to = at(line, t);
      result.toStop = index;
    }
  });
  return result;
}

// Recompute junctions when moving either line, preserving the angle of the
// dependent stroke. Releasing a missing divider extends to the next one.
function reconnect(line: CutLine, previous: CutLine[]) {
  const { fromStop, toStop } = line;
  const start = fromStop === undefined ? undefined : intersection(line, previous[fromStop]);
  const end = toStop === undefined ? undefined : intersection(line, previous[toStop]);
  // If a divider slides past the free handle of a short stroke, keep the
  // stroke on its original side by moving that handle to the frame edge.
  const edge = extendCut(line);
  return {
    from: start !== undefined ? at(line, start) : end !== undefined && end <= 0 ? edge.from : line.from,
    to: end !== undefined ? at(line, end) : start !== undefined && start >= 1 ? edge.to : line.to,
  };
}

export function editCut(lines: CutLine[], index: number, line: CutLine, screenLength?: number) {
  const next = lines.slice(0, index);
  next.push(stopAtDividers(line, next, screenLength));
  for (const later of lines.slice(index + 1)) next.push(stopAtDividers(reconnect(later, next), next));
  return next;
}

export function translateCut(lines: CutLine[], index: number, moved: CutLine) {
  const connected = reconnect({ ...lines[index], ...moved }, lines.slice(0, index));
  return editCut(lines, index, connected);
}

export function removeCut(lines: CutLine[], index: number) {
  const next = lines.slice(0, index);
  for (const line of lines.slice(index + 1)) next.push(stopAtDividers(line, next));
  return next;
}
