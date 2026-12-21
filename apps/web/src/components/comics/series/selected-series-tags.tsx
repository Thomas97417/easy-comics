import { isSeriesTag, type SeriesTag } from "@my-better-t-app/backend/series-tags";
import { Minus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cycleTag, type TagFilter } from "@/lib/comic/series-sort";
import { cn } from "@/lib/utils";

export type SeriesTagSelection<T extends TagFilter = SeriesTag> = {
  value: T[];
  onChange: (tags: T[]) => void;
  disabled?: boolean;
};

export function SelectedSeriesTags({ value, onChange, disabled, compact, discover }: SeriesTagSelection<TagFilter> & {
  compact?: boolean;
  discover?: boolean;
}) {
  if (!value.length) return null;
  return (
    <div role="group" aria-label="Tags sélectionnés" className="mt-2 min-w-0">
      {!compact && (
        <div className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold">
          <span aria-live="polite">{value.length} {value.length > 1 ? "tags sélectionnés" : "tag sélectionné"}</span>
          <Button type="button" variant="link" className="h-7 px-0 font-semibold" onClick={() => onChange([])}>
            Tout effacer
          </Button>
        </div>
      )}
      <div className={cn(
        "flex flex-wrap gap-1.5 overflow-y-auto overscroll-contain p-0.5 [scrollbar-width:thin]",
        discover ? "max-h-38 [@media(max-height:35rem)]:max-h-19" : "max-h-20",
      )}>
        {value.map(item => {
          const included = isSeriesTag(item);
          const tag = included ? item : item.slice(1);
          const remove = () => onChange(value.filter(other => other !== item));
          if (discover && included) return (
            <div key={tag} className="flex max-w-full rounded-lg bg-accent text-accent-foreground">
              <Button
                type="button" variant="ghost" aria-label={`Exclure le tag ${tag}`}
                className="h-auto min-h-8 min-w-0 shrink rounded-l-lg py-1 pr-1 pl-2 font-semibold whitespace-normal hover:bg-foreground/5"
                onClick={() => onChange(cycleTag(value, item))}
              >
                {tag}
              </Button>
              <Button
                type="button" variant="ghost" aria-label={`Retirer le tag ${tag}`}
                className="h-auto min-h-8 rounded-r-lg pr-2 pl-0.5 hover:bg-foreground/5" onClick={remove}
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          );
          return (
            <Button
              key={tag} type="button" variant="ghost" disabled={disabled}
              className={cn(
                "h-auto min-h-8 max-w-full rounded-lg px-2 py-1 text-xs font-semibold whitespace-normal",
                included ? "bg-accent text-accent-foreground hover:bg-accent/70" : "bg-destructive/10 text-destructive hover:bg-destructive/20",
              )}
              aria-label={included ? `Retirer le tag ${tag}` : `Retirer l’exclusion du tag ${tag}`} onClick={remove}
            >
              {!included && <Minus className="size-3.5" aria-hidden="true" />}
              {tag} <X className="size-3.5" aria-hidden="true" />
            </Button>
          );
        })}
      </div>
    </div>
  );
}
