import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { Search, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cycleTag, seriesFilterArgs, type FormatFilter, type TagFilter } from "@/lib/comic/series-sort";
import { searchSeriesTags } from "@/lib/comic/series-tag-search";
import { cn } from "@/lib/utils";
import { SelectedSeriesTags, type SeriesTagSelection } from "./selected-series-tags";
import { SeriesTagButton } from "./series-tag-button";
import { SeriesTagCategory } from "./series-tag-category";
import { useDiscoverTagCounts, type TagCounts } from "./use-series-tag-counts";

type Selection = SeriesTagSelection<TagFilter>;
type Counts = { usage: TagCounts; matches: TagCounts };

export function DiscoverTagBrowser({ value, onChange, format }: Selection & { format?: FormatFilter }) {
  const counts = useDiscoverTagCounts(seriesFilterArgs(value, format));
  return (
    <>
      {value.length > 0 && (
        <div className="-mt-2 mb-2 flex shrink-0 items-start justify-between gap-2">
          <SelectedSeriesTags value={value} onChange={onChange} compact discover />
          <Button type="button" variant="link" className="mt-2 px-0 font-semibold" onClick={() => onChange([])}>
            Tout effacer
          </Button>
        </div>
      )}
      {counts ? <SeriesTagBrowser value={value} onChange={onChange} discover={counts} />
        : <p role="status" className="py-6 text-center text-sm text-muted-foreground">Chargement des tags…</p>}
    </>
  );
}

export function SeriesTagBrowser({ value, onChange, discover }: Selection & { discover?: Counts }) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ button: HTMLButtonElement; top: number } | null>(null);
  const selected = new Set(value);
  const groups = searchSeriesTags(query).map(({ label, tags }) => ({
    label,
    // Garder les boutons à leur place entre les clics d'inclusion et d'exclusion.
    tags: discover ? tags.filter(tag => discover.usage.has(tag) || stateOf(tag) !== "neutral")
      .sort((a, b) => (discover.usage.get(b) ?? 0) - (discover.usage.get(a) ?? 0)) : tags,
  })).filter(group => group.tags.length);
  const searching = !!query.trim();

  function stateOf(tag: SeriesTag) {
    if (selected.has(tag)) return discover ? "included" : "selected";
    return selected.has(`-${tag}`) ? "excluded" : "neutral";
  }

  function countOf(tag: SeriesTag) {
    if (!discover) return undefined;
    return discover.matches.get(tag) ?? 0;
  }

  // Quand la sélection en tête gagne une ligne, garder le tag sous le pointeur
  // pour que le clic suivant porte toujours sur le même bouton.
  useLayoutEffect(() => {
    const previous = anchor.current;
    anchor.current = null;
    if (!previous?.button.isConnected || !list.current) return;
    const bounds = list.current.getBoundingClientRect();
    const button = previous.button.getBoundingClientRect();
    const top = Math.max(bounds.top + 2, Math.min(previous.top, bounds.bottom - button.height - 2));
    list.current.scrollTop += button.top - top;
  }, [value]);

  function toggle(tag: SeriesTag, button?: HTMLButtonElement) {
    if (discover && button) anchor.current = { button, top: button.getBoundingClientRect().top };
    if (discover) onChange(cycleTag(value, tag));
    else onChange(selected.has(tag) ? value.filter(item => item !== tag) : [...value, tag]);
  }

  return (
    <>
      <div className="relative shrink-0">
        <Search aria-hidden="true" className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" />
        <Input
          ref={input} aria-label="Rechercher un tag" placeholder="Rechercher un tag…" autoComplete="off"
          className={cn("h-10 rounded-lg bg-background px-9 text-base md:text-[13px]", discover && "border-border bg-muted/75")}
          value={query} onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            const choices = groups.flatMap(group => group.tags).filter(tag => countOf(tag) !== 0 || stateOf(tag) !== "neutral");
            if (searching && choices.length === 1) {
              toggle(choices[0]);
              setQuery("");
            }
          }}
        />
        {query && (
          <Button type="button" size="icon" variant="ghost" aria-label="Effacer la recherche"
            className="absolute top-1 right-1 rounded-md" onClick={() => { setQuery(""); input.current?.focus(); }}>
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
      <div key={query} ref={list} className={cn(
        "mt-3 min-h-28 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin] [@media(max-height:35rem)]:[aside_&]:min-h-16",
        discover && searching && value.length > 0 && "[&>div:only-child]:min-h-[calc(100%+2.75rem)]",
        !discover && "divide-y border-t",
      )}>
        {!groups.length && <p aria-live="polite" className="py-6 text-center text-sm text-muted-foreground">
          {discover && !searching ? "Aucune série publique avec des tags." : "Aucun tag trouvé."}
        </p>}
        {groups.map(({ label, tags }) => (
          <SeriesTagCategory
            key={label} label={label} discover={!!discover} searching={searching}
            count={tags.filter(tag => stateOf(tag) !== "neutral").length} total={tags.length}
          >
            <div role="group" aria-label={label} className="flex flex-wrap gap-1.5 px-0.5 pt-0.5 pb-3.5">
              {tags.map(tag => (
                <SeriesTagButton key={tag} tag={tag} state={stateOf(tag)} count={countOf(tag)} onToggle={toggle} />
              ))}
            </div>
          </SeriesTagCategory>
        ))}
      </div>
      {!discover && value.length > 0 && (
        <div className="shrink-0 border-t pb-2">
          <SelectedSeriesTags value={value} onChange={onChange} />
        </div>
      )}
    </>
  );
}
