import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SelectedSeriesTags } from "../series/selected-series-tags";
import { SeriesTagBrowser } from "../series/series-tag-browser";
import { SeriesTagDialog } from "../series/series-tag-picker";

type Props = { tags: SeriesTag[]; onChange: (tags: SeriesTag[]) => void };
const description = "Les séries doivent avoir tous les tags choisis.";

export function SeriesTagPanel({ tags, onChange }: Props) {
  return (
    <aside aria-label="Filtrer les séries par tags" className="sticky top-5 col-start-2 row-start-1 hidden h-[clamp(24rem,calc(100dvh-7rem),48rem)] flex-col overflow-y-auto rounded-xl border bg-muted/40 px-4 pt-4 pb-2 lg:flex">
      <h2 className="comic-type section-title text-[1.375rem]">Filtrer par tags</h2>
      <p className="mt-1 mb-3 text-xs leading-5 text-muted-foreground">{description}</p>
      <SeriesTagBrowser value={tags} onChange={onChange} />
    </aside>
  );
}

export function SeriesTagFilter({ tags, onChange }: Props) {
  return (
    <SeriesTagDialog
      value={tags} onChange={onChange} title="Filtrer par tags" description={description} confirm="Voir les séries"
      trigger={
        <Button
          aria-label="Filtrer les séries par tags" type="button" variant={tags.length ? "secondary" : "outline"}
          className="h-[2.875rem] gap-2 rounded-lg px-3 text-sm font-semibold lg:hidden @max-[32rem]:px-2 @max-[32rem]:text-[13px]"
        >
          <Tags aria-hidden="true" className="@max-[32rem]:hidden" />
          Tags
        </Button>
      }
    />
  );
}

export function ActiveSeriesTags({ tags, onChange }: Props) {
  return (
    <div className="mb-5 lg:hidden">
      <SelectedSeriesTags value={tags} onChange={onChange} />
    </div>
  );
}
