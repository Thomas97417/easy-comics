import { motion, newEffect, tones, type EffectPreset } from "@/lib/comic/graphics/styles";
import type { ComicPage } from "@/lib/comic/model";
import { ComicSurface } from "../comic-surface";
import { tileClass } from "./designer-controls";

const paper: ComicPage = { id: "sample", name: "", background: "#ffffff", layers: [], width: 430, height: 180 };

function effectSample(preset: EffectPreset) {
  const layer = newEffect(paper, preset);
  return {
    ...paper,
    width: 260,
    height: 144,
    layers: [{ ...layer, x: 0, y: 0, width: 260, height: 144, opacity: 100 }],
  };
}

const categories = [
  { title: "Lignes d’action", items: motion },
  { title: "Trames manga", items: tones },
].map(({ title, items }) => ({ title, items: items.map((preset) => ({ preset, page: effectSample(preset) })) }));

export function EffectPresets({ select, current }: { select: (preset: EffectPreset) => void; current: string }) {
  return categories.map(({ title, items }) => (
    <div key={title}>
      <h3 className="mb-1.5 font-semibold">{title}</h3>
      <div className="grid grid-cols-4 gap-1.5">
        {items.map(({ preset, page }) => (
          <button
            type="button"
            className={tileClass}
            key={preset.name}
            aria-pressed={preset.style.pattern === current}
            onClick={() => select(preset)}
          >
            <ComicSurface page={page} previewWidth={212} className="w-full rounded-md" />
            <span className="max-w-full text-[10px] leading-tight [overflow-wrap:anywhere] sm:text-[11px]">
              {preset.name}
            </span>
          </button>
        ))}
      </div>
    </div>
  ));
}
