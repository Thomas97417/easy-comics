import { Autocomplete } from "@base-ui/react/autocomplete";
import { parseCatalogSearch, tagToken } from "@/lib/comic/catalog-search";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useQuery_experimental as useQuery } from "convex/react";
import { Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useSeriesTagCounts } from "../series/use-series-tag-counts";
import { SearchFilters } from "./search-filters";
import { SearchResults, searchGroups } from "./search-results";

const label = "Rechercher une série, un tag, un chapitre ou un créateur";

function SearchField({ mobile }: { mobile?: { input: RefObject<HTMLInputElement | null>; close: () => void } }) {
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [debounced, setDebounced] = useState("");
  const localInput = useRef<HTMLInputElement>(null);
  const input = mobile?.input ?? localInput;
  const submit = useRef<HTMLAnchorElement>(null);
  const keyboardChoice = useRef(false);
  const draft = useMemo(() => parseCatalogSearch(value), [value]);
  const text = draft.active ? "" : value.trim();
  const active = !!mobile || open;
  const counts = useSeriesTagCounts(active);
  function close() {
    keyboardChoice.current = false;
    setOpen(false);
    setValue("");
    mobile?.close();
  }
  function update(next: string) {
    keyboardChoice.current = false;
    setOpen(true);
    setValue(next);
    input.current?.focus();
  }

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(text), 200);
    return () => clearTimeout(timer);
  }, [text]);

  const result = useQuery({
    query: api.comicSearch.suggestions,
    args: active && text && text === debounced ? { text } : "skip",
  });
  // Toujours filtrer la dernière réponse complète pour pouvoir élargir la recherche en effaçant.
  const data = result.status === "success" ? result.data : undefined;
  const [previous, setPrevious] = useState(data);
  const suggestions = active && text && result.status === "pending" ? previous : data;
  if (suggestions !== previous) setPrevious(suggestions);
  const status = !text ? "success" : result.status === "success" && !counts ? "pending" : result.status;
  const groups = useMemo(() => {
    if (!draft.active) return searchGroups(text, counts, suggestions, status === "pending");
    if (draft.error || (draft.pending && !draft.pending.endsWith("tag"))) return [];
    const available = new Map(counts);
    for (const tag of draft.tags.keys()) available.delete(tag);
    return searchGroups(draft.query, available, undefined, false);
  }, [text, counts, suggestions, status, draft]);
  const results = active && (
    <div className="max-h-[min(74dvh,var(--available-height,76dvh)-1.5rem)] overflow-y-auto overscroll-contain">
      {!text && <SearchFilters draft={draft} update={update} close={close} submit={submit} />}
      <SearchResults groups={groups} status={status} onSelect={close}
        hideMessage={!text && !(draft.pending?.endsWith("tag") && draft.query)}
        onTag={tag => update([...draft.tokens, tagToken(tag, draft.pending === "-tag")].join(" ") + " ")}
      />
    </div>
  );

  return (
    <Autocomplete.Root
      inline={!!mobile} items={groups} filteredItems={groups} autoHighlight={draft.ready ? false : "always"} openOnInputClick
      value={value} open={active}
      onValueChange={(next) => {
        keyboardChoice.current = false;
        setValue(next);
        setOpen(!!next.trim());
      }}
      onOpenChange={(next, details) => {
        if (!next && details.event instanceof KeyboardEvent && details.event.key === "Enter") return;
        setOpen(next);
      }}
    >
      <div role="search" className={cn("relative", mobile && "mr-11")}>
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Autocomplete.Input
          ref={input}
          aria-label={label}
          placeholder="Titre, tag, créateur…"
          maxLength={2048}
          autoComplete="off"
          enterKeyHint="search"
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") keyboardChoice.current = true;
            // Une suggestion survolée ne doit pas remplacer les filtres validés au clavier.
            if (event.key === "Enter" && draft.ready && !keyboardChoice.current) {
              event.preventBaseUIHandler();
              event.preventDefault();
              submit.current?.click();
              return;
            }
            // Le classement de Convex peut encore changer la première suggestion.
            if (event.key === "Enter" && status === "pending") event.preventBaseUIHandler();
          }}
          render={<Input className="h-10 rounded-full bg-muted/50 px-9 text-base md:text-sm" />}
        />
        <Autocomplete.Clear
          aria-label="Effacer la recherche"
          render={<Button type="button" variant="ghost" size="icon" className="absolute top-1 right-1 rounded-full text-muted-foreground" />}
        >
          <X aria-hidden="true" className="size-4" />
        </Autocomplete.Clear>
      </div>
      {mobile ? results : (
        <Autocomplete.Portal>
          <Autocomplete.Positioner sideOffset={10} collisionPadding={16} className="z-50 data-anchor-hidden:hidden">
            <Autocomplete.Popup className="w-96 rounded-2xl border-2 border-brand-foreground bg-popover p-1.5 text-popover-foreground shadow-[4px_4px_0_var(--brand-foreground)] dark:border-black dark:shadow-black">
              {results}
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      )}
    </Autocomplete.Root>
  );
}

export function HeaderSearch() {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  return (
    <>
      <div className="ml-auto hidden min-w-0 max-w-sm flex-1 md:block">
        <SearchField />
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger
          aria-label={label}
          render={<Button type="button" variant="ghost" size="icon" className="ml-auto size-10 rounded-full md:hidden" />}
        >
          <Search className="size-5" aria-hidden="true" />
        </DialogTrigger>
        <DialogContent
          initialFocus={input}
          className="top-3 grid-cols-[minmax(0,1fr)] translate-y-0 gap-2 rounded-2xl border p-2 sm:max-w-md [&>[data-slot=dialog-close]]:size-10"
        >
          <DialogTitle className="sr-only">{label}</DialogTitle>
          <SearchField mobile={{ input, close: () => setOpen(false) }} />
        </DialogContent>
      </Dialog>
    </>
  );
}
