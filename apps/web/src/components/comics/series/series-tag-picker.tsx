import { isSeriesTag, seriesTags } from "@my-better-t-app/backend/series-tags";
import { ChevronDown, Tags } from "lucide-react";
import { useState, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { FormatFilter, TagFilter } from "@/lib/comic/series-sort";
import { ComicDialogContent } from "../comic-dialog";
import { SelectedSeriesTags, type SeriesTagSelection } from "./selected-series-tags";
import { DiscoverTagBrowser, SeriesTagBrowser } from "./series-tag-browser";

export function SeriesTagPicker({ value, onChange, disabled }: SeriesTagSelection) {
  const selectTags = (tags: TagFilter[]) => onChange(tags.filter(isSeriesTag));
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="mb-2 text-sm font-bold">
        Tags de la série <span className="text-xs font-medium text-muted-foreground">(facultatif)</span>
      </legend>
      <SeriesTagDialog
        value={value} onChange={selectTags} title="Tags de la série" confirm="Valider les tags"
        description="Choisissez les tags qui décrivent votre série."
        trigger={
          <Button type="button" disabled={disabled} variant="outline" className="h-10 w-full rounded-md text-[13px] font-semibold">
            <Tags aria-hidden="true" />
            {value.length ? `Modifier les tags (${value.length})` : "Choisir les tags"}
          </Button>
        }
      />
      <SelectedSeriesTags value={value} onChange={selectTags} disabled={disabled} compact />
      {value.length > 1 && <PrimaryTagMenu value={value} onChange={onChange} disabled={disabled} />}
    </fieldset>
  );
}

// Le premier tag fournit le genre affiché sur les cartes et guide les suggestions de webtoons.
function PrimaryTagMenu({ value, onChange, disabled }: SeriesTagSelection) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        render={<Button type="button" variant="ghost" className="mt-1 max-w-full rounded-md px-1" />}
      >
        <span className="text-muted-foreground">Tag principal</span>
        <span className="truncate font-semibold">{value[0]}</span>
        <ChevronDown aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60 rounded-lg border p-1">
        <DropdownMenuRadioGroup aria-label="Tag principal" value={value[0]} onValueChange={next => {
          const tag = value.find(item => item === next);
          if (tag) onChange([tag, ...value.filter(item => item !== tag)]);
        }}>
          {value.map(tag => (
            <DropdownMenuRadioItem key={tag} value={tag} closeOnClick className="min-h-9 cursor-pointer rounded-md data-checked:text-primary">
              {tag}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SeriesTagDialog({ value, onChange, trigger, title, description, confirm, discover = false, format }: SeriesTagSelection<TagFilter> & {
  discover?: boolean;
  format?: FormatFilter;
  trigger: ReactElement;
  title: string;
  description: ReactNode;
  confirm: string;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <Dialog onOpenChange={open => { if (open) setDraft(value); }}>
      <DialogTrigger render={trigger} />
      <ComicDialogContent
        title={title} description={description} initialFocus={interaction => interaction !== "touch"}
        className="flex h-[min(46rem,calc(100dvh-2rem))] flex-col sm:max-w-xl"
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-4 sm:px-6">
          {discover && draft.length > 0 && (
            <div className="-mt-2 mb-2 flex shrink-0 items-start justify-between gap-2">
              <SelectedSeriesTags value={draft} onChange={setDraft} compact discover />
              <Button type="button" variant="link" className="mt-2 px-0 font-semibold" onClick={() => setDraft([])}>
                Tout effacer
              </Button>
            </div>
          )}
          {discover ? <DiscoverTagBrowser value={draft} onChange={setDraft} format={format} />
            : <SeriesTagBrowser value={draft} onChange={setDraft} />}
        </div>
        <div className="flex items-center justify-between gap-2 border-t p-4 sm:px-6">
          {!discover && <span className="hidden text-xs text-muted-foreground sm:inline">{seriesTags.length} tags disponibles</span>}
          <DialogClose render={<Button type="button" variant="outline" className="ml-auto h-10 rounded-md px-4" />}>
            Annuler
          </DialogClose>
          <DialogClose
            render={<Button type="button" className="h-10 rounded-md px-4 font-semibold" />}
            onClick={() => onChange(draft)}
          >
            {confirm}
          </DialogClose>
        </div>
      </ComicDialogContent>
    </Dialog>
  );
}
