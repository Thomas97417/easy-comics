import { useCallback, useLayoutEffect, useRef, useState } from "react";

export function useResizeMeasurement<T, E extends HTMLElement = HTMLDivElement>(measure: (element: E) => T, initial: T) {
  const ref = useRef<E>(null);
  const [size, setSize] = useState(initial);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setSize(measure(element));
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(element);
    update();
    return () => observer?.disconnect();
  }, [measure]);

  return [ref, size] as const;
}

export function useGridColumns<E extends HTMLElement = HTMLDivElement>(enabled: boolean) {
  const measure = useCallback((element: E) => {
    if (!enabled) return 0;
    const tracks = window.getComputedStyle(element).gridTemplateColumns;
    return tracks && tracks !== "none" ? tracks.split(" ").length : 0;
  }, [enabled]);
  return useResizeMeasurement(measure, 0);
}
