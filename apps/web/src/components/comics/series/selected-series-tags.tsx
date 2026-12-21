import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SeriesTagSelection = {
  value: SeriesTag[];
  onChange: (tags: SeriesTag[]) => void;
  disabled?: boolean;
};

export function SelectedSeriesTags({ value, onChange, disabled, compact, discover }: SeriesTagSelection & {
  compact?: boolean;
  discover?: boolean;
}) {
  if (!value.length) return null;
  return (
    <div role="group" aria-label="Tags sélectionnés" className="mt-2">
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
        {value.map(tag => (
          <Button
            key={tag} type="button" variant="ghost" disabled={disabled}
            className="h-auto min-h-8 max-w-full rounded-lg bg-accent px-2 py-1 text-xs font-semibold whitespace-normal text-accent-foreground hover:bg-accent/70"
            aria-label={`Retirer le tag ${tag}`} onClick={() => onChange(value.filter(item => item !== tag))}
          >
            {tag} <X className="size-3.5" aria-hidden="true" />
          </Button>
        ))}
      </div>
    </div>
  );
}
