import { maxSeriesTags, seriesTags, type SeriesTag } from "@my-better-t-app/backend/series-tags";
import { Button } from "@/components/ui/button";

type Props = {
  value: SeriesTag[];
  onChange: (tags: SeriesTag[]) => void;
  disabled?: boolean;
  filter?: boolean;
};

export function SeriesTagPicker({ value, onChange, disabled, filter }: Props) {
  const full = value.length >= maxSeriesTags;
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="mb-2 w-full">
        <span className="flex flex-wrap items-baseline justify-between gap-1">
          <span className="text-sm font-bold">
            {filter ? "Filtrer par tags" : <>Tags de la série <span className="text-xs font-medium text-muted-foreground">(facultatif)</span></>}
          </span>
          <span role="status" className="text-xs tabular-nums text-muted-foreground">
            {value.length} / {maxSeriesTags}<span className="sr-only"> tags sélectionnés</span>
          </span>
        </span>
      </legend>
      {filter && <p className="mb-3 text-xs leading-5 text-muted-foreground">Les séries doivent avoir tous les tags sélectionnés.</p>}
      <div className="flex flex-wrap gap-1.5">
        {seriesTags.map((tag) => {
          const selected = value.includes(tag);
          return (
            <Button
              key={tag} type="button" variant={selected ? "default" : "outline"}
              className="rounded-md px-2.5 font-semibold" aria-pressed={selected}
              disabled={disabled || (full && !selected)}
              onClick={() => onChange(selected ? value.filter((item) => item !== tag) : [...value, tag])}
            >
              {tag}
            </Button>
          );
        })}
      </div>
    </fieldset>
  );
}
