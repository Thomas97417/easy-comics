import { useMemo, useSyncExternalStore } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ComicFont } from "@/lib/comic/fonts";
import type { ComicPage } from "@/lib/comic/model";

// Keep typing and font previews local to their subscribers, outside undo and autosave.
function draftValue<T extends string>() {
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

function createTextDraft(layerId: string) {
  return { layerId, ...draftValue<string>(), font: draftValue<ComicFont>() };
}

export type TextFieldDraft = ReturnType<typeof createTextDraft>;

const emptyText = () => null;
const emptySubscribe = () => () => {};

export function useDraftText<T extends string>(draft?: ReturnType<typeof draftValue<T>>) {
  return useSyncExternalStore(draft?.subscribe ?? emptySubscribe, draft?.getSnapshot ?? emptyText, emptyText);
}

export function useStudioTextDraft(editor: ComicEditor, page: ComicPage, enabled: boolean) {
  const { draftKey, layer } = editor;
  const layerId =
    enabled && page.id === editor.page.id &&
    (layer?.kind === "text" || layer?.kind === "bubble") && !layer.locked ? layer.id : undefined;
  const field = useMemo(
    () => layerId ? createTextDraft(layerId) : undefined,
    [draftKey, page.id, layerId],
  );

  function commit() {
    if (!field) return;
    const text = field.getSnapshot();
    if (text === null) return;
    editor.updateLayer(field.layerId, { text });
    field.onChange(null);
  }

  return { field, commit };
}
