import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { usePaginatedQuery } from "convex/react";
import { BookOpen, Check, ChevronDown, Layers3, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { comicChapters } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { creationInput } from "./creation-ui";
import type { NewSeries } from "./series-form";

const formats = [
  { icon: BookOpen, label: "BD indépendante", chapter: false },
  { icon: Layers3, label: "Chapitre de série", chapter: true },
];

type SeriesProps = {
  series?: NewSeries;
  onSelect: (series: NewSeries) => void;
  onCreate: () => void;
  disabled: boolean;
};

function SeriesPicker({ series, onSelect, onCreate, disabled }: SeriesProps) {
  const { results, status, loadMore } = usePaginatedQuery(api.comicSeries.listMine, {}, { initialNumItems: 24 });
  const options = series && !results.some((item) => item._id === series._id) ? [series, ...results] : results;
  if (!options.length && status === "LoadingFirstPage") return <p role="status">Chargement des séries…</p>;
  return (
    <div className="space-y-1">
      {options.length ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={disabled}
            render={<Button type="button" variant="outline" className={cn(creationInput, "h-11 w-full cursor-pointer justify-between text-sm font-bold")} />}
          >
            <span className="truncate">{series?.title ?? "Choisir une série"}</span>
            <ChevronDown className="size-4" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="rounded-lg border-2 border-(--site-ink) p-1 shadow-[3px_3px_var(--site-shadow)]">
            <DropdownMenuRadioGroup
              value={series?._id ?? ""}
              onValueChange={(id) => {
                const selected = options.find((item) => item._id === id);
                if (selected) onSelect(selected);
              }}
            >
              {options.map((item) => (
                <DropdownMenuRadioItem
                  key={item._id} value={item._id} closeOnClick
                  className="cursor-pointer rounded-sm py-2.5 text-sm font-bold data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  <span title={item.title} className="line-clamp-2 min-w-0 flex-1 wrap-anywhere">{item.title}</span>
                  <span className="shrink-0 text-xs font-medium text-muted-foreground">{comicChapters(item.chapterCount)}</span>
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
      ) : <p className="text-sm text-muted-foreground">Créez une série pour y publier ce chapitre.</p>}
      <Button type="button" variant="ghost" className="h-9 cursor-pointer gap-1 rounded-lg px-1 text-[13px] font-bold text-primary" disabled={disabled} onClick={onCreate}>
        <Plus className="size-4" aria-hidden="true" /> Créer une série
      </Button>
    </div>
  );
}

type Props = SeriesProps & { chapter: boolean; onChange: (chapter: boolean) => void };

export function PublicationFormat({ chapter, onChange, ...picker }: Props) {
  return (
    <fieldset className="min-w-0 space-y-3" disabled={picker.disabled}>
      <legend className="mb-2 text-sm font-bold">Format de publication</legend>
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {formats.map(({ label, icon: Icon, chapter: isChapter }) => (
          <Label
            key={label}
            className="relative cursor-pointer flex-col justify-center gap-2 rounded-md border-2 bg-background px-2 py-3.5 text-center text-[13px] leading-tight font-bold text-balance hover:border-input has-checked:border-(--site-ink) has-checked:bg-(--site-yellow) has-checked:text-(--site-ink) has-checked:shadow-[2px_2px_var(--site-shadow)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input
              type="radio" name="publication-format" value={isChapter ? "chapter" : "standalone"}
              className="sr-only peer" checked={chapter === isChapter} onChange={() => onChange(isChapter)}
            />
            <span aria-hidden="true" className="absolute top-2 right-2 grid size-4 place-items-center rounded-full border border-input text-transparent peer-checked:border-(--site-ink) peer-checked:bg-(--site-ink) peer-checked:text-white">
              <Check className="size-3" strokeWidth={3} />
            </span>
            <Icon className="size-6" aria-hidden="true" />
            {label}
          </Label>
        ))}
      </div>
      {chapter && <SeriesPicker {...picker} />}
    </fieldset>
  );
}
