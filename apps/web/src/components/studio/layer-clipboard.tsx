import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { entriesToCopy, pasteLayerEntries, type LayerClipboard } from "@/lib/comic/layer-clipboard";

type Clipboard = LayerClipboard & {
  last: { draftKey: string; pageId: string; entryId: string; offset: number };
};

const ClipboardContext = createContext<{
  value?: Clipboard;
  write: (value: Clipboard) => void;
} | null>(null);

// Les onglets d’un même atelier partagent la copie jusqu’à la fermeture de l’atelier.
export function LayerClipboardProvider({ children }: { children: ReactNode }) {
  const [value, write] = useState<Clipboard>();
  const clipboard = useMemo(() => ({ value, write }), [value]);
  return <ClipboardContext value={clipboard}>{children}</ClipboardContext>;
}

export function useLayerClipboard(editor: ComicEditor, onPaste?: () => void) {
  const clipboard = useContext(ClipboardContext);
  const { layerIndex, selectedEntries, protectedLayerIds, page, draftKey } = editor;
  const entries = useMemo(() => entriesToCopy(layerIndex, selectedEntries, protectedLayerIds),
    [layerIndex, selectedEntries, protectedLayerIds]);

  function copy() {
    if (!clipboard || !entries.length) return;
    // Les modifications de l’éditeur sont immuables. Conserver uniquement les
    // branches sélectionnées permet aussi de réutiliser les fichiers image.
    clipboard.write({
      entries, width: page.width, height: page.height,
      last: { draftKey, pageId: page.id, entryId: entries[0].id, offset: 0 },
    });
    toast.success("Sélection copiée", "Vous pouvez la coller dans une autre page ou un autre projet.");
  }

  function paste() {
    if (!clipboard?.value) return;
    const { last } = clipboard.value;
    const repeated = last.draftKey === draftKey && last.pageId === page.id && layerIndex.byId.has(last.entryId);
    const offset = repeated ? last.offset + 20 : 0;
    const added = pasteLayerEntries(clipboard.value, page, offset);
    editor.appendLayers(added, "all");
    clipboard.write({ ...clipboard.value, last: { draftKey, pageId: page.id, entryId: added[0].id, offset } });
    onPaste?.();
  }

  return {
    copy: { disabled: !editor.ready || !clipboard || !entries.length, run: copy },
    paste: { disabled: !editor.ready || !clipboard?.value, run: paste },
  };
}
