import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { bubblePresets, matchesBubblePreset, presetAppearance, type BubbleAppearance } from "@/lib/comic/bubbles/presets";
import type { BubbleLayer, LayerUpdate } from "@/lib/comic/model";
import { BubblePreview } from "./bubble-preview";
import { MangaControls } from "./manga-controls";

type Props = {
  layer: BubbleLayer;
  onChange: (patch: LayerUpdate) => void;
  onPreview?: (appearance: BubbleAppearance | null) => void;
};

export function BubblePresetGallery({ layer, onChange, onPreview }: Props) {
  useEffect(() => () => onPreview?.(null), [layer.id, onPreview]);

  return (
    <section className="space-y-2.5 border-b px-4 py-4">
      <h3 className="text-[13px] font-semibold">Modèles de bulles</h3>
      <div className="grid grid-cols-3 gap-1.5">
        {bubblePresets.map((preset, index) => {
          const { id, name } = preset;
          const appearance = presetAppearance(layer, preset.appearance);
          const current = matchesBubblePreset(layer, appearance);
          const preview = () => {
            if (!layer.locked) onPreview?.(current ? null : appearance);
          };
          return (
            <Button
              key={id}
              type="button"
              variant="outline"
              aria-pressed={current}
              disabled={layer.locked}
              className="h-14 min-w-0 cursor-pointer flex-col gap-0.5 rounded-[8px] px-0.5 text-[10px] @max-[17rem]/inspector:px-0 @max-[17rem]/inspector:tracking-tighter aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-foreground"
              onPointerEnter={(event) => { if (event.pointerType !== "touch") preview(); }}
              onPointerLeave={() => onPreview?.(null)}
              onFocus={preview}
              onBlur={() => onPreview?.(null)}
              onKeyDown={(event) => {
                const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[event.key];
                if (!step) return;
                event.preventDefault();
                const buttons = event.currentTarget.parentElement?.querySelectorAll("button");
                buttons?.[index + step]?.focus();
              }}
              onClick={() => {
                onPreview?.(null);
                if (!current) onChange(appearance);
              }}
            >
              <BubblePreview preset={preset} className={"size" in preset ? "h-7 w-14" : "h-6 w-12"} />
              {name}
            </Button>
          );
        })}
      </div>
      {layer.bubbleStyle?.shape === "manga" && <MangaControls layer={layer} onChange={onChange} onPreview={onPreview} />}
    </section>
  );
}
