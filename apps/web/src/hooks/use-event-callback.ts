import { useCallback, useLayoutEffect, useRef } from "react";

// Keep event handlers stable for memoized rows, with the latest committed editor state.
export function useEventCallback<Args extends unknown[], Result>(handler: (...args: Args) => Result) {
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  }, [handler]);
  return useCallback((...args: Args) => latest.current(...args), []);
}
