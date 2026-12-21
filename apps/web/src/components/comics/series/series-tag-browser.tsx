import { seriesTagGroups, type SeriesTag } from "@my-better-t-app/backend/series-tags";
import {
  BookOpen, ChevronDown, Coffee, Drama, Fingerprint, Ghost, Heart, Landmark, PanelsTopLeft,
  Rocket, Search, Swords, Trophy, UserRound, WandSparkles, X, type LucideIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { searchSeriesTags } from "@/lib/comic/series-tag-search";
import { SelectedSeriesTags, type SeriesTagSelection } from "./selected-series-tags";

const icons = {
  Genres: PanelsTopLeft, "Manga et publics": BookOpen, "Fantasy et magie": WandSparkles,
  "Science et futur": Rocket, "Combat et progression": Swords, "Personnages et destins": UserRound,
  "Amour et relations": Heart, "Époques et lieux": Landmark, "Créatures et esprits": Ghost,
  "Société et quotidien": Coffee, "Crime et suspense": Fingerprint, "Arts et sports": Trophy, Ambiances: Drama,
} satisfies Record<typeof seriesTagGroups[number]["label"], LucideIcon>;

export function SeriesTagBrowser({ value, onChange }: SeriesTagSelection) {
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
          className="h-10 rounded-lg bg-background px-9 text-base md:text-[13px]"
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
      <div key={query} className="mt-3 min-h-28 flex-1 divide-y overflow-y-auto overscroll-contain border-t [scrollbar-width:thin] [@media(max-height:35rem)]:[aside_&]:min-h-16">
        {!groups.length && <p aria-live="polite" className="py-6 text-center text-sm text-muted-foreground">Aucun tag trouvé.</p>}
        {groups.map(({ label, tags }) => {
          const Icon = icons[label];
          const count = tags.filter(tag => selected.has(tag)).length;
          const options = (
            <div role="group" aria-label={label} className="flex flex-wrap gap-1.5 px-0.5 pt-0.5 pb-3.5">
              {tags.map(tag => (
                <Button
                  key={tag} type="button" variant={selected.has(tag) ? "default" : "outline"}
                  className="h-auto min-h-8 max-w-full rounded-lg px-2.5 py-1 text-[13px] font-medium whitespace-normal hover:border-primary/40 pointer-coarse:min-h-10"
                  aria-pressed={selected.has(tag)} onClick={() => toggle(tag)}
                >
                  {tag}
                </Button>
              ))}
            </div>
          );
          if (searching) return (
            <div key={label}>
              <h3 className="py-3 text-xs font-semibold text-muted-foreground">{label}</h3>
              {options}
            </div>
          );
          return (
            <Collapsible key={label} defaultOpen={label === "Genres"}>
              <CollapsibleTrigger
                className="group flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-sm px-0.5 py-2 text-left text-[13px] font-semibold outline-offset-[-2px] hover:text-primary"
              >
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                {label}
                <span aria-hidden="true" className="ml-auto text-xs font-medium text-muted-foreground tabular-nums">
                  {count ? <b className="text-primary">{count} / {tags.length}</b> : tags.length}
                </span>
                <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-aria-expanded:rotate-180" />
              </CollapsibleTrigger>
              <CollapsibleContent>{options}</CollapsibleContent>
            </Collapsible>
          );
        })}
      </div>
      {value.length > 0 && (
        <div className="shrink-0 border-t pb-2">
          <SelectedSeriesTags value={value} onChange={onChange} />
        </div>
      )}
    </>
  );
}
