import { useMemo, useState } from "react";
import type { SoundPreset } from "@my-better-t-app/backend/graphic-presets";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { matchesSoundPreset, soundCategories, soundGroups, type SoundCategory } from "@/lib/comic/graphics/sound-catalog";
import { newSound, type SoundLayer } from "@/lib/comic/graphics/styles";
import { newPage } from "@/lib/comic/model";
import { ComicSurface } from "../comic-surface";
import { tileClass } from "./designer-controls";

const paper = newPage("", { width: 430, height: 180 });

type Props = {
  layer: SoundLayer;
  defaultCategory: SoundCategory;
  select: (preset: SoundPreset) => void;
};

export function SoundPresets({ layer, defaultCategory, select }: Props) {
  const [category, setCategory] = useState(() =>
    soundCategories.find(({ examples }) => examples.some(({ preset }) => matchesSoundPreset(layer, preset))) ?? defaultCategory
  );
  const samples = useMemo(() => category.examples.map((example) => ({
    ...example,
    page: { ...paper, layers: [{ ...newSound(paper, example.preset), rotation: 0 }] },
  })), [category]);

  return (
    <section className="space-y-2" aria-label="Exemples d’onomatopées">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">Exemples</h3>
        <Select value={category.name} onValueChange={(name) => {
          const next = soundCategories.find((item) => item.name === name);
          if (next) setCategory(next);
        }}>
          <SelectTrigger aria-label="Catégorie d’onomatopées" className="w-44 min-w-0 cursor-pointer rounded-md bg-muted">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} className="rounded-lg p-1 shadow-lg">
            {soundGroups.map((group) => (
              <SelectGroup key={group.label}>
                <SelectLabel className="py-1.5 text-[11px] font-medium">{group.label}</SelectLabel>
                {group.categories.map(({ name }) => (
                  <SelectItem key={name} value={name} className="cursor-pointer rounded-md">
                    {name}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {samples.map(({ id, label, preset, page }) => (
          <button
            type="button"
            className={tileClass}
            aria-label={`Style ${preset.text} · ${label}`}
            aria-pressed={matchesSoundPreset(layer, preset)}
            onClick={() => select(preset)}
            key={id}
          >
            <ComicSurface page={page} previewWidth={300} className="w-full rounded-md" />
            <span className="text-center text-[10px] leading-tight sm:text-[11px]">{label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
