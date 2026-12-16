import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { Tags, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SeriesTagPicker } from "../series/series-tag-picker";

type Props = { tags: SeriesTag[]; onChange: (tags: SeriesTag[]) => void };

export function SeriesTagFilter({ tags, onChange }: Props) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label="Filtrer les séries par tags"
        render={<Button type="button" variant={tags.length ? "secondary" : "outline"} className="h-[2.875rem] gap-2 rounded-lg px-3 text-sm font-semibold @max-[32rem]:px-2 @max-[32rem]:text-[13px]" />}
      >
        <Tags aria-hidden="true" className="@max-[32rem]:hidden" />
        Tags
      </PopoverTrigger>
      <PopoverContent
        align="start" aria-label="Filtrer les séries par tags"
        className="max-h-[var(--available-height)] w-[min(23rem,calc(100vw-2rem))] gap-4 overflow-y-auto rounded-lg p-4"
      >
        <SeriesTagPicker filter value={tags} onChange={onChange} />
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" className="rounded-md" disabled={!tags.length} onClick={() => onChange([])}>
            Effacer les tags
          </Button>
          <PopoverClose render={<Button type="button" variant="secondary" className="rounded-md px-4" />}>
            Fermer
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function ActiveSeriesTags({ tags, onChange }: Props) {
  return (
    <div role="group" aria-label="Tags sélectionnés" className="mb-5 flex flex-wrap items-center gap-2">
      {tags.map((tag) => (
        <Button
          key={tag} type="button" variant="ghost" className="rounded-md bg-accent font-semibold text-accent-foreground"
          aria-label={`Retirer le tag ${tag}`} onClick={() => onChange(tags.filter((item) => item !== tag))}
        >
          {tag} <X className="size-3.5" aria-hidden="true" />
        </Button>
      ))}
      {tags.length > 1 && (
        <Button type="button" variant="link" onClick={() => onChange([])}>Tout effacer</Button>
      )}
    </div>
  );
}
