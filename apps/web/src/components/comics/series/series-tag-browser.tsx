import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { Search, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { searchSeriesTags } from "@/lib/comic/series-tag-search";
import { cn } from "@/lib/utils";
import { SelectedSeriesTags, type SeriesTagSelection } from "./selected-series-tags";
import { SeriesTagCategory } from "./series-tag-category";

const tagStyle = "h-auto min-h-8 max-w-full rounded-lg px-2.5 py-1 text-[13px] font-medium whitespace-normal hover:border-primary/40 pointer-coarse:min-h-10";
const tagButton = cn(buttonVariants({ variant: "outline" }), tagStyle);
const selectedTagButton = cn(buttonVariants(), tagStyle);

export function SeriesTagBrowser({ value, onChange, discover = false }: SeriesTagSelection & { discover?: boolean }) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const groups = searchSeriesTags(query);
  const searching = !!query.trim();
  const selected = new Set(value);
  function toggle(tag: SeriesTag) {
    onChange(selected.has(tag) ? value.filter(item => item !== tag) : [...value, tag]);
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
            if (searching && groups.length === 1 && groups[0].tags.length === 1) {
              toggle(groups[0].tags[0]);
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
      <div key={query} className={cn(
        "mt-3 min-h-28 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin] [@media(max-height:35rem)]:[aside_&]:min-h-16",
        !discover && "divide-y border-t",
      )}>
        {!groups.length && <p aria-live="polite" className="py-6 text-center text-sm text-muted-foreground">Aucun tag trouvé.</p>}
        {groups.map(({ label, tags }) => (
          <SeriesTagCategory
            key={label} label={label} discover={discover} searching={searching}
            count={tags.filter(tag => selected.has(tag)).length} total={tags.length}
          >
            <div role="group" aria-label={label} className="flex flex-wrap gap-1.5 px-0.5 pt-0.5 pb-3.5">
              {tags.map(tag => (
                <button
                  key={tag} type="button" className={selected.has(tag) ? selectedTagButton : tagButton}
                  aria-pressed={selected.has(tag)} onClick={() => toggle(tag)}
                >
                  {tag}
                </button>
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
