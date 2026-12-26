import { useSyncExternalStore } from "react";

// Keep previews local to their subscribers, outside undo and autosave.
export function draftValue<T>() {
  let current: T | null = null;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onChange(value: T | null) {
      if (current === value) return;
      current = value;
      listeners.forEach((listener) => listener());
    },
  };
}

const emptyValue = () => null;
const emptySubscribe = () => () => {};

export function useDraftValue<T>(draft?: ReturnType<typeof draftValue<T>>) {
  return useSyncExternalStore(draft?.subscribe ?? emptySubscribe, draft?.getSnapshot ?? emptyValue, emptyValue);
}
