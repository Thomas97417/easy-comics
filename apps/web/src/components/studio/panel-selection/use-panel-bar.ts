import { useLayoutEffect, useRef, type RefObject } from "react";
import { clamp, rotatedBounds } from "@/lib/comic/geometry";
import type { FrameLayer } from "@/lib/comic/model";

export function usePanelBar(frame: FrameLayer, scale: number, viewport: RefObject<HTMLDivElement | null>) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const bar = ref.current;
    const view = viewport.current;
    const paper = bar?.parentElement;
    if (!bar || !view || !paper) return;
    const box = rotatedBounds(frame);
    function position() {
      if (!bar || !view || !paper) return;
      const rect = paper.getBoundingClientRect();
      const bounds = view.getBoundingClientRect();
      const left = bounds.left + view.clientLeft - rect.left;
      const top = bounds.top + view.clientTop - rect.top;
      const right = left + view.clientWidth;
      const bottom = top + view.clientHeight;
      const x = box.x * scale,
        y = box.y * scale;
      const endX = x + box.width * scale,
        endY = y + box.height * scale;
      bar.hidden = endX < left || endY < top || x > right || y > bottom;
      if (bar.hidden) return;
      const width = bar.offsetWidth,
        height = bar.offsetHeight;
      const center = (Math.max(left, x) + Math.min(right, endX)) / 2;
      const above = y - height - 31;
      const below = endY + 16;
      const preferred = above < top + 5 && below + height < bottom - 5 ? below : above;
      bar.dataset.position = preferred === below ? "below" : "above";
      bar.style.left = clamp(center - width / 2, left + 6, right - width - 6) + "px";
      bar.style.top = clamp(preferred, top + 5, bottom - height - 5) + "px";
    }
    const observer = new ResizeObserver(position);
    observer.observe(view);
    observer.observe(paper);
    observer.observe(bar);
    view.addEventListener("scroll", position, { passive: true });
    position();
    return () => {
      observer.disconnect();
      view.removeEventListener("scroll", position);
    };
  }, [frame, scale, viewport]);
  return ref;
}
