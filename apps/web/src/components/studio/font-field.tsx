import { Clock3, Search, Star, X } from "lucide-react";
import { useContext, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { fontGroups, type FontView } from "@/lib/comic/font-catalog";
import { readFontPreferences, rememberFont, toggleFavoriteFont } from "@/lib/comic/font-preferences";
import { comicFonts, textFont, type ComicFont } from "@/lib/comic/fonts";
import { FontList } from "./fonts/font-list";
import { ChoiceTrigger } from "./inspector-fields";
import { ProjectTabContext } from "./projects/project-tab";
import { IconButton } from "./studio-controls";

type Props = {
  value: ComicFont;
  disabled?: boolean;
  onPreview?: (font: ComicFont | null) => void;
  onSelect: (font: ComicFont) => void;
};

export function FontField({ value, disabled, onPreview, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  useEffect(() => () => onPreview?.(null), [onPreview]);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) onPreview?.(null);
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <ChoiceTrigger label="Police" disabled={disabled} popover>
        <span style={{ font: textFont(value, 14) }}>{comicFonts[value]?.name ?? "Personnalisé"}</span>
      </ChoiceTrigger>
      <PopoverContent
        aria-label="Choisir une police" align="end" sideOffset={7}
        className="h-[min(26rem,var(--available-height))] w-[max(18rem,var(--anchor-width))] max-w-[calc(100vw-1rem)] gap-0 overflow-hidden rounded-lg p-0 shadow-lg"
      >
        <FontPicker value={value} onPreview={onPreview} onSelect={id => {
          changeOpen(false);
          if (id !== value) onSelect(id);
        }} />
      </PopoverContent>
    </Popover>
  );
}

const views = [
  { id: "all", label: "Toutes", Icon: null },
  { id: "favorites", label: "Favoris", Icon: Star },
  { id: "recent", label: "Récentes", Icon: Clock3 },
] as const;

function FontPicker({ value, onPreview, onSelect }: Props) {
  const ownerId = useContext(ProjectTabContext)?.ownerId;
  const [preferences, setPreferences] = useState(() => readFontPreferences(ownerId));
  const [view, setView] = useState<FontView>("all");
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const groups = fontGroups(view, query, preferences);
  const first = groups[0]?.fonts[0];

  function select(id: ComicFont) {
    rememberFont(id, ownerId);
    onSelect(id);
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing || !first) return;
    if (event.key === "Enter" && event.target === input.current) {
      event.preventDefault();
      select(first);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    if (event.target === input.current && (event.key === "Home" || event.key === "End")) return;
    event.preventDefault();
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-value]"));
    const index = rows.findIndex(row => row.parentElement?.contains(event.target as Node));
    let next = event.key === "ArrowDown" ? index + 1 : index - 1;
    if (event.key === "Home") next = 0;
    if (event.key === "End" || (event.key === "ArrowUp" && index < 0)) next = rows.length - 1;
    (rows[next] ?? input.current)?.focus();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={navigate}>
      <div className="shrink-0 space-y-2 border-b p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            type="search" ref={input} aria-label="Rechercher une police" placeholder="Rechercher une police…"
            className="h-9 rounded-md px-8 text-base sm:text-sm [&::-webkit-search-cancel-button]:hidden"
            autoComplete="off" spellCheck={false}
            value={query} onChange={event => { onPreview?.(null); setQuery(event.target.value); }}
          />
          {query && (
            <IconButton label="Effacer la recherche" className="absolute top-0.5 right-0.5" onClick={() => {
              setQuery("");
              input.current?.focus();
            }}>
              <X />
            </IconButton>
          )}
        </div>
        <div role="group" aria-label="Afficher les polices" className="flex gap-0.5 rounded-lg bg-muted p-0.5">
          {views.map(({ id, label, Icon }) => (
            <Button
              key={id} type="button" variant="ghost" aria-pressed={id === view}
              className="flex-1 gap-1 rounded-md px-1.5 text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs"
              onClick={() => { onPreview?.(null); setView(id); }}
            >
              {Icon && <Icon aria-hidden="true" className="size-3.5" />}{label}
            </Button>
          ))}
        </div>
      </div>
      {first ? (
        <FontList
          key={view + ":" + query} groups={groups} favorites={preferences.favorites} value={value}
          select={select} preview={onPreview} toggle={id => setPreferences(toggleFavoriteFont(id, ownerId))}
        />
      ) : (
        <p role="status" className="m-auto max-w-60 px-3 text-center text-sm text-muted-foreground">
          {query.trim() ? "Aucune police ne correspond à la recherche." : view === "favorites"
            ? "Cliquez sur l’étoile d’une police pour la retrouver ici."
            : "Les huit dernières polices choisies apparaîtront ici."}
        </p>
      )}
    </div>
  );
}
