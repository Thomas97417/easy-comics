import { Eye, EyeOff } from "lucide-react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { Layer } from "@/lib/comic/model";
import { LayerLockButton } from "../layer-lock-button";
import { IconButton } from "../studio-controls";

export function LayerActions({ editor, layer }: { editor: ComicEditor; layer: Layer }) {
  const { layerIndex, protectedLayerIds } = editor;
  const blocked = protectedLayerIds.has(layer.id);
  const locked = layer.locked || blocked;
  const Visibility = layer.hidden ? EyeOff : Eye;
  return (
    <span data-no-drag className="flex items-center [&>button]:size-8">
      <IconButton
        label={`${layer.hidden ? "Afficher" : "Masquer"} · ${layer.name}`}
        disabled={locked}
        onClick={() => {
          editor.updateLayer(layer.id, { hidden: !layer.hidden });
          if (!layer.hidden && layer.id === editor.layer?.id && editor.frame) editor.selectLayer(editor.frame.id);
        }}
      >
        <Visibility />
      </IconButton>
      <LayerLockButton
        name={layer.name}
        locked={layer.locked}
        disabled={blocked}
        inherited={layerIndex.inheritedLocks.has(layer.id)}
        onToggle={() => editor.setEntriesLocked(new Set([layer.id]), !layer.locked)}
      />
    </span>
  );
}
