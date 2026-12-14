import { useLayoutEffect, useRef, useState } from "react";

export function useResizeMeasurement<T>(measure: (element: HTMLDivElement) => T, initial: T) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(initial);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setSize(measure(element));
    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => observer.disconnect();
  }, [measure]);

  return [ref, size] as const;
}
