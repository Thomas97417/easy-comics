import { useLayoutEffect, useRef, useState } from "react";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import { rowGap, type LayerRows, type LayerTreeRow } from "./layer-tree-rows";

const overscan = 3;

function rowAt(rows: LayerTreeRow[], offset: number) {
  let low = 0;
  let high = rows.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (rows[middle].top + rows[middle].height < offset) low = middle + 1;
    else high = middle;
  }
  return low;
}

export function layerWindow(
  { rows, byId, height }: LayerRows,
  top: number,
  viewport: number,
  pinned: (string | null)[],
) {
  // The browser clamps scrollTop after a group collapses, after this render.
  const offset = Math.min(top, Math.max(0, height - viewport));
  const start = Math.max(0, rowAt(rows, offset) - overscan);
  const end = Math.min(rows.length, rowAt(rows, offset + viewport) + overscan + 1);
  const positions = new Set<number>();
  for (let i = start; i < end; i++) positions.add(i);
  for (const id of pinned) {
    const row = id && byId.get(id);
    if (row) positions.add(row.position);
  }

  // A spacer replaces any number of omitted rows, including the gaps between them.
  const items: (LayerTreeRow | number)[] = [];
  let cursor = 0;
  for (const position of [...positions].sort((a, b) => a - b)) {
    const row = rows[position];
    if (row.top > cursor) items.push(row.top - cursor - rowGap);
    items.push(row);
    cursor = row.top + row.height + rowGap;
  }
  if (cursor < height) items.push(height - cursor - rowGap);
  return items;
}

function measureList(element: HTMLUListElement) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return { height: element.clientHeight / rem, rem };
}

export function useLayerWindow(layout: LayerRows, draggingId: string | null) {
  const [list, { height, rem }] = useResizeMeasurement(measureList, { height: 20, rem: 16 });
  const [focusId, setFocusId] = useState<string | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const previousDrag = useRef<string | null>(null);

  // A keyboard move can jump over an entire expanded group. Once the list
  // settles, reveal the focused handle at its final (or cancelled) position.
  useLayoutEffect(() => {
    const previous = previousDrag.current;
    previousDrag.current = draggingId;
    const element = list.current;
    if (!element || draggingId || !previous || previous !== focusId) return;
    const row = layout.byId.get(previous);
    if (!row) return;
    const top = row.top * rem;
    const bottom = (row.top + row.height) * rem;
    element.scrollTop = Math.min(top, Math.max(element.scrollTop, bottom - element.clientHeight));
    setScrollTop(element.scrollTop);
  }, [draggingId, focusId, layout, list, rem]);

  return {
    list,
    rem,
    items: layerWindow(layout, scrollTop / rem, height, [focusId, draggingId]),
    setScrollTop,
    setFocusId,
  };
}
