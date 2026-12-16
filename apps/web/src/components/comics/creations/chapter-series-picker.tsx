import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { maxComicTitleLength } from "@my-better-t-app/backend/comic-file";
import { usePaginatedQuery } from "convex/react";
import { ChevronDown } from "lucide-react";
import { useId } from "react";
import { CompactCount } from "@/components/compact-count";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { comicEpisodes, comicChapters } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { creationInput } from "./creation-ui";

type Props = {
  series?: OwnedSeries;
  webtoon?: boolean;
  onSelect: (series: OwnedSeries | undefined) => void;
  title: string;
  onTitleChange: (title: string) => void;
  disabled: boolean;
};

const seriesOption = "cursor-pointer rounded-sm py-2.5 text-sm font-bold data-highlighted:bg-accent data-highlighted:text-accent-foreground";

export function ChapterSeriesPicker({ webtoon, series, onSelect, title, onTitleChange, disabled }: Props) {
  const fieldId = useId();
  const { results, status, loadMore } = usePaginatedQuery(api.comicSeries.listMine, { webtoon: !!webtoon }, { initialNumItems: 24 });
  const current = results.find((item) => item._id === series?._id);
  const selection = current ?? series;
  const options = series && !current ? [series, ...results] : results;
  const unit = webtoon ? "l’épisode" : "le chapitre";

  return (
    <fieldset className="min-w-0 space-y-3" disabled={disabled}>
      <legend className="mb-2 text-sm font-bold">Série</legend>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={disabled}
          render={<Button type="button" variant="outline" className={cn(creationInput, "h-11 w-full cursor-pointer justify-between text-sm font-bold")} />}
        >
          <span className="truncate">{selection?.title ?? "Nouvelle série"}</span>
          <ChevronDown className="size-4" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="rounded-lg border p-1 shadow-md">
          <DropdownMenuRadioGroup
            value={selection?._id ?? ""}
            onValueChange={(id) => onSelect(options.find((item) => item._id === id))}
          >
            <DropdownMenuRadioItem value="" closeOnClick className={seriesOption}>Nouvelle série</DropdownMenuRadioItem>
            {options.map((item) => (
              <DropdownMenuRadioItem key={item._id} value={item._id} closeOnClick className={seriesOption}>
                <span title={item.title} className="line-clamp-2 min-w-0 flex-1 wrap-anywhere">{item.title}</span>
                <span className="shrink-0 text-xs font-medium text-muted-foreground"><CompactCount count={item.chapterCount} format={item.webtoon ? comicEpisodes : comicChapters} /></span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          {status !== "Exhausted" && (
            <DropdownMenuItem disabled={status !== "CanLoadMore"} closeOnClick={false} onClick={() => loadMore(24)} className="cursor-pointer rounded-lg font-bold text-primary">
              {status === "CanLoadMore" ? "Plus de séries" : "Chargement…"}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {selection ? (
        <p className="text-sm text-muted-foreground">Ce projet deviendra {unit} {selection.chapterCount + 1}.</p>
      ) : (
        <div className="space-y-2">
          <Label htmlFor={fieldId} className="text-sm font-bold">Titre de la série</Label>
          <Input id={fieldId} className={cn(creationInput, "h-11")} maxLength={maxComicTitleLength} required
            value={title} onChange={(event) => onTitleChange(event.target.value)} />
          <p className="text-sm text-muted-foreground">Ce projet deviendra {unit} 1.</p>
        </div>
      )}
    </fieldset>
  );
}
