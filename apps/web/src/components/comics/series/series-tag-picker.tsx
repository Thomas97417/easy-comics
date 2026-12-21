import { maxSeriesTags, seriesTags, type SeriesTag } from "@my-better-t-app/backend/series-tags";
import { Check, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  value: SeriesTag[];
  onChange: (tags: SeriesTag[]) => void;
  disabled?: boolean;
};

export function SeriesTagPicker({ value, onChange, disabled }: Props) {
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="mb-2 w-full">
        <span className="flex flex-wrap items-baseline justify-between gap-1">
          <span className="text-sm font-bold">
            Tags de la série <span className="text-xs font-medium text-muted-foreground">(facultatif)</span>
          </span>
          <span role="status" className="text-xs tabular-nums text-muted-foreground">
            {value.length} / {maxSeriesTags}<span className="sr-only"> tags sélectionnés</span>
          </span>
        </span>
      </legend>
      <SeriesTagOptions value={value} onChange={onChange} disabled={disabled} />
    </fieldset>
  );
}

export function SeriesTagOptions({ value, onChange, disabled, icons }: Props & { icons?: Record<SeriesTag, LucideIcon> }) {
  const full = value.length >= maxSeriesTags;
  return (
    <div className={icons ? "grid grid-cols-2 gap-2" : "flex flex-wrap gap-1.5"}>
      {seriesTags.map((tag) => {
        const selected = value.includes(tag);
        const Icon = icons && (selected ? Check : icons[tag]);
        return (
          <Button
            key={tag} type="button" variant={selected ? "default" : "outline"}
            className={cn(
              "rounded-md px-2.5 font-semibold",
              icons && "h-9 justify-start gap-2 rounded-lg px-2 text-[13px] transition-colors max-[360px]:gap-1.5 max-[360px]:px-1.5 max-[360px]:text-xs pointer-coarse:h-10",
              icons && !selected && "hover:border-primary/40 hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent",
            )}
            aria-pressed={selected} disabled={disabled || (full && !selected)}
            onClick={() => onChange(selected ? value.filter((item) => item !== tag) : [...value, tag])}
          >
            {Icon && <Icon aria-hidden="true" className={cn("size-4", selected ? "stroke-[2.5]" : "text-muted-foreground")} />}
            {tag}
          </Button>
        );
      })}
    </div>
  );
}
