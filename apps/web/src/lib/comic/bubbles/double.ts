import type { BubbleBounds } from "./layout";
import type { BubbleStyle } from "./style";

// Both ellipses contain the frame centre so a ray cast from there can
// reach any point on the outer contour when dragging the tail.
export function doubleLobes(box: BubbleBounds, style: BubbleStyle) {
  const rx = box.width * 0.29;
  const ry = box.height * 0.38;
  const dx = (box.width / 2 - rx) * (style.firstLobe === "left" ? -1 : 1);
  const dy = ry - box.height / 2;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  return { cx, cy, dx, dy, rx, ry };
}

export function doubleOutline(box: BubbleBounds, style: BubbleStyle) {
  const { cx, cy, dx, dy, rx, ry } = doubleLobes(box, style);
  // Scale to unit circles to find their intersections, then trace only the
  // exposed arcs. Both junctions are exact vertices of the same closed path.
  const angle = Math.atan2(dy / ry, dx / rx);
  const arc = Math.acos(-Math.hypot(dx / rx, dy / ry));
  return [1, -1].flatMap((side) =>
    Array.from({ length: 96 }, (_, i) => {
      const a = angle - arc + 2 * arc * i / 96;
      return {
        x: cx + side * (dx + rx * Math.cos(a)),
        y: cy + side * (dy + ry * Math.sin(a)),
      };
    }),
  );
}

// A blank line explicitly separates the replies. For existing dialogue prefer
// a sentence or a line break near the middle, without rewriting the layer.
export function splitDialogue(text: string, separator?: number): [string, string] {
  if (separator !== undefined && text.startsWith("\n\n", separator)) {
    return [text.slice(0, separator), text.slice(separator + 2)];
  }
  const blank = /\r?\n[ \t]*\r?\n/.exec(text);
  if (blank) return [text.slice(0, blank.index), text.slice(blank.index + blank[0].length)];
  let best = Infinity;
  let pair: [string, string] = [text, ""];
  for (const gap of text.matchAll(/(?<![«“(])[ \t\r\n]+(?![!?;:.,%…»”)])/gu)) {
    const start = gap.index;
    const end = start + gap[0].length;
    if (!start || end === text.length) continue;
    const boundary = gap[0].includes("\n") || /[.!?…]/.test(text[start - 1]);
    const cost = Math.abs(start + end - text.length) / text.length + (boundary ? 0 : 0.45);
    if (cost < best) {
      best = cost;
      pair = [text.slice(0, start), text.slice(end)];
    }
  }
  return pair;
}

export function joinDialogue(first: string, second: string) {
  return { text: first + "\n\n" + second, dialogueBreak: first.length };
}
