import { maxSeriesTags, type SeriesTag } from "@my-better-t-app/backend/series-tags";
import {
  Castle, Coffee, Compass, Drama, Fingerprint, Ghost, Heart, Landmark, Laugh,
  Rocket, Search, Shield, Smile, Swords, Tags, Trophy, WandSparkles, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SeriesTagOptions } from "../series/series-tag-picker";

type Props = { tags: SeriesTag[]; onChange: (tags: SeriesTag[]) => void };

const tagIcons = {
  Action: Swords, Aventure: Compass, Drame: Drama, Enquête: Search,
  Fantastique: WandSparkles, Fantasy: Castle, Historique: Landmark, Horreur: Ghost,
  Humour: Laugh, Jeunesse: Smile, Romance: Heart, "Science-fiction": Rocket,
  Sport: Trophy, "Super-héros": Shield, Thriller: Fingerprint, "Tranche de vie": Coffee,
};

function TagSelection({ tags, onChange }: Props) {
  return (
    <div>
      <div className="mb-2 flex min-h-8 items-center gap-2">
        <h2 className="comic-type section-title text-[1.375rem]">Filtrer par tags</h2>
        <span aria-live="polite" className="text-xs font-semibold text-muted-foreground tabular-nums">
          {tags.length} / {maxSeriesTags}<span className="sr-only"> tags sélectionnés</span>
        </span>
        {tags.length > 0 && (
          <Button type="button" variant="link" className="ml-auto px-0 font-semibold" onClick={() => onChange([])}>
            Tout effacer
          </Button>
        )}
      </div>
      <p className="mb-4 text-xs leading-5 text-muted-foreground">Les séries doivent avoir tous les tags choisis.</p>
      <SeriesTagOptions value={tags} onChange={onChange} icons={tagIcons} />
    </div>
  );
}

export function SeriesTagPanel(props: Props) {
  return (
    <aside aria-label="Filtrer les séries par tags" className="sticky top-5 col-start-2 row-start-1 hidden max-h-[calc(100dvh-2.5rem)] overflow-y-auto rounded-xl border bg-muted/40 p-4 lg:block">
      <TagSelection {...props} />
    </aside>
  );
}

export function SeriesTagFilter({ tags, onChange }: Props) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label="Filtrer les séries par tags"
        render={<Button type="button" variant={tags.length ? "secondary" : "outline"} className="h-[2.875rem] gap-2 rounded-lg px-3 text-sm font-semibold lg:hidden @max-[32rem]:px-2 @max-[32rem]:text-[13px]" />}
      >
        <Tags aria-hidden="true" className="@max-[32rem]:hidden" />
        Tags
      </PopoverTrigger>
      <PopoverContent
        aria-label="Filtrer les séries par tags"
        className="max-h-[var(--available-height)] w-[min(22rem,calc(100vw-1.5rem))] gap-4 overflow-y-auto rounded-xl p-4 max-[360px]:p-3 lg:hidden"
      >
        <TagSelection tags={tags} onChange={onChange} />
        <PopoverClose render={<Button type="button" variant="secondary" className="h-10 rounded-md" />}>
          Fermer
        </PopoverClose>
      </PopoverContent>
    </Popover>
  );
}

export function ActiveSeriesTags({ tags, onChange }: Props) {
  return (
    <div role="group" aria-label="Tags sélectionnés" className="mb-5 flex flex-wrap items-center gap-2 lg:hidden">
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
