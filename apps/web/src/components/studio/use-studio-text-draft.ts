import { useMemo } from "react";
import { draftValue } from "@/hooks/use-draft-value";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { joinDialogue } from "@/lib/comic/bubbles/double";
import type { BubbleAppearance } from "@/lib/comic/bubbles/presets";
import type { ComicFont } from "@/lib/comic/fonts";
import type { ComicPage } from "@/lib/comic/model";

function createTextDraft(layerId: string) {
  return {
    layerId, ...draftValue<string>(),
    replies: draftValue<ReturnType<typeof joinDialogue>>(),
    font: draftValue<ComicFont>(),
    bubble: draftValue<BubbleAppearance>(),
  };
}

export type TextFieldDraft = ReturnType<typeof createTextDraft>;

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
    const replies = field.replies.getSnapshot();
    if (replies) {
      editor.updateLayer(field.layerId, replies);
      field.replies.onChange(null);
      return;
    }
    const text = field.getSnapshot();
    if (text === null) return;
    editor.updateLayer(field.layerId, { text });
    field.onChange(null);
  }

  return { field, commit };
}
