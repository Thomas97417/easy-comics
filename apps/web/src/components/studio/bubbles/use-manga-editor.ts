import { createContext, useState } from "react";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { bubbleLayout } from "@/lib/comic/bubbles/layout";
import { mangaHandles } from "@/lib/comic/bubbles/manga-curve";
import { reshapeManga } from "@/lib/comic/bubbles/manga-edit";
import type { MangaPoint } from "@/lib/comic/bubbles/style";

type Mode = "points" | "draw";
type Selection = { id: string; mode: Mode; index?: number };
export const MangaEditorContext = createContext<ReturnType<typeof useMangaEditor> | null>(null);

export function useMangaEditor(editor: ComicEditor, enabled: boolean, start: () => void) {
  const [selection, setSelection] = useState<Selection>();
  const current = editor.layer;
  const editable = enabled && current?.kind === "bubble" && current.bubbleStyle?.shape === "manga" &&
    !current.hidden && !current.locked && editor.canEditSelection && editor.selectedLayers.length === 1
    ? current : undefined;
  if (selection && selection.id !== editable?.id) setSelection(undefined);
  if (!editable) return null;
  const layer = editable;

  const { box, style } = bubbleLayout(layer);
  const points = mangaHandles(box, style.mangaPoints, style.relief);
  const index = selection?.index;
  const selected = index !== undefined ? points[index] : undefined;
  function choose(mode?: Mode, index?: number) {
    if (mode && !selection) start();
    setSelection(mode ? { id: layer.id, mode, index } : undefined);
  }
  function update(points: MangaPoint[], index?: number) {
    const patch = reshapeManga(layer, points);
    if (!patch) {
      toast.error("Tracé impossible", "Gardez au moins trois points et évitez de croiser le contour.");
      return;
    }
    editor.updateLayer(layer.id, patch);
    choose("points", index);
  }
  function remove() {
    if (!selected || points.length <= 3) return;
    update(points.filter((_, i) => i !== index));
  }
  function corner() {
    if (!selected) return;
    update(points.map((p, i) => i === index ? { ...p, corner: !p.corner } : p), index);
  }
  return { layer, mode: selection?.mode, index, selected, points, choose, update, remove, corner };
}
