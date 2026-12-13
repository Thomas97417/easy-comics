import { useMemo, useState } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { mapLayers } from "@/lib/comic/layer-stack";
import type { ComicPage } from "@/lib/comic/model";
import type { TextFieldDraft } from "./inspector-fields";

type Draft = { draftKey: string; pageId: string; layerId: string; text: string };

export function useStudioTextDraft(editor: ComicEditor, page: ComicPage, enabled: boolean) {
  const [draft, setDraft] = useState<Draft>();
  const { draftKey, layer } = editor;
  const editableLayer =
    enabled && page.id === editor.page.id &&
    (layer?.kind === "text" || layer?.kind === "bubble") && !layer.locked ? layer : undefined;
  const active = editableLayer && draft?.draftKey === draftKey &&
    draft.pageId === page.id && draft.layerId === editableLayer.id ? draft : undefined;
  if (draft && !active) setDraft(undefined);

  const canvasPage = useMemo(() => {
    if (!active) return page;
    const { layerId, text } = active;
    const layers = mapLayers(page.layers, (item) =>
      item.id === layerId && (item.kind === "text" || item.kind === "bubble") && item.text !== text
        ? { ...item, text }
        : item,
    );
    return layers === page.layers ? page : { ...page, layers };
  }, [active, page]);

  const field: TextFieldDraft | undefined = editableLayer && {
    value: active?.text ?? null,
    onChange: (text) => setDraft(text === null ? undefined : {
      draftKey, pageId: page.id, layerId: editableLayer.id, text,
    }),
  };

  function commit() {
    if (!active) return;
    editor.updateLayer(active.layerId, { text: active.text });
    setDraft(undefined);
  }

  return { canvasPage, field, commit };
}
