import { useMemo, useSyncExternalStore } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ComicPage } from "@/lib/comic/model";

// Only the text field and the artwork need to update on every keystroke.
function createTextDraft(layerId: string) {
  let text: string | null = null;
  const listeners = new Set<() => void>();
  return {
    layerId,
    getSnapshot: () => text,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onChange(value: string | null) {
      if (text === value) return;
      text = value;
      listeners.forEach((listener) => listener());
    },
  };
}

export type TextFieldDraft = ReturnType<typeof createTextDraft>;

const emptyText = () => null;
const emptySubscribe = () => () => {};

export function useDraftText(draft?: TextFieldDraft) {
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
