import { Button } from "@/components/ui/button";
import { bubblePresets, matchesBubblePreset } from "@/lib/comic/bubbles/presets";
import type { BubbleLayer, LayerUpdate } from "@/lib/comic/model";
import { BubblePreview } from "./bubble-preview";

export function BubblePresetGallery({ layer, onChange }: { layer: BubbleLayer; onChange: (patch: LayerUpdate) => void }) {
  return (
    <section className="space-y-2.5 border-b px-4 py-4">
      <h3 className="text-[13px] font-semibold">Modèles de bulles</h3>
      <div className="grid grid-cols-3 gap-1.5">
        {bubblePresets.map(({ id, name, appearance }) => {
          const current = matchesBubblePreset(layer, appearance);
          return (
            <Button
              key={id}
              type="button"
              variant="outline"
              aria-pressed={current}
              disabled={layer.locked}
              className="h-14 min-w-0 cursor-pointer flex-col gap-0.5 rounded-[8px] px-0.5 text-[10px] aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-foreground"
              onClick={() => {
                if (!current) onChange(appearance);
              }}
            >
              <BubblePreview appearance={appearance} className="h-6 w-12" />
              {name}
            </Button>
          );
        })}
      </div>
    </section>
  );
}
