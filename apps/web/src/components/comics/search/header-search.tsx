import { Autocomplete } from "@base-ui/react/autocomplete";
import { Search } from "lucide-react";
import { useMemo, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { parseCatalogSearch, tagToken } from "@/lib/comic/catalog-search";
import { SearchBar, searchLabel } from "./search-bar";
import { SearchResults } from "./search-results";
import { useSearchSuggestions } from "./use-search-suggestions";

type FieldProps = {
  portal?: RefObject<HTMLDivElement | null>;
  mobile?: { input: RefObject<HTMLInputElement | null>; close: () => void };
};

function SearchField({ mobile, portal }: FieldProps) {
  const [value, setValue] = useState("");
  const [chips, setChips] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const localInput = useRef<HTMLInputElement>(null);
  const clear = useRef<HTMLButtonElement>(null);
  const input = mobile?.input ?? localInput;
  const active = !!mobile || open;
  const selection = useMemo(() => parseCatalogSearch(chips.join(" ")), [chips]);
  const draft = useMemo(() => value ? parseCatalogSearch([...chips, value].join(" ")) : selection, [chips, value, selection]);
  const { groups, status } = useSearchSuggestions(active, draft, selection);

  function close() {
    setOpen(false);
    setValue("");
    setChips([]);
    mobile?.close();
  }

  function update(next: string[], rest = "") {
    // Réinitialiser aussi la ligne active de l’autocomplétion avant de remplacer les suggestions.
    if (!rest) clear.current?.click();
    setChips(next);
    setValue(rest);
    setOpen(true);
    input.current?.focus();
  }

  function type(next: string) {
    // Une commande reste modifiable jusqu’au séparateur, notamment pendant la saisie des nombres.
    if (/\s$/.test(next)) {
      const completed = parseCatalogSearch([...chips, next].join(" "));
      if (completed.ready) return update(completed.tokens);
    }
    setValue(next);
    setOpen(!!next.trim() || !!chips.length);
  }

  const showResults = groups.length > 0 || !!draft.error || !!draft.text || !!(draft.pending?.endsWith("tag") && draft.query);
  const results = active && showResults && (
    <div className="max-h-[min(74dvh,var(--available-height,76dvh)-1.5rem)] overflow-y-auto overscroll-contain">
      {draft.error && <p role="alert" className="px-3 py-2 text-sm text-destructive">{draft.error}</p>}
      <SearchResults groups={groups} status={status} onSelect={close} hideMessage={!!draft.error}
        onTag={tag => update([...draft.tokens, tagToken(tag, draft.pending === "-tag")])}
      />
    </div>
  );

  return (
    <Autocomplete.Root
      inline={!!mobile} items={groups} filteredItems={groups} autoHighlight={draft.ready ? false : "always"} openOnInputClick
      highlightItemOnHover={!draft.ready} value={value} open={active} onValueChange={type}
      onOpenChange={(next, details) => {
        if (!next && details.event instanceof KeyboardEvent && details.event.key === "Enter") return;
        setOpen(next);
      }}
    >
      <SearchBar input={input} clear={clear} chips={chips} draft={draft} pending={status === "pending"} mobile={!!mobile}
        remove={index => update(chips.filter((_, i) => i !== index), value)} close={close} />
      {mobile ? results : results && (
        <Autocomplete.Portal container={portal}>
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
  // Placer le lien Collections juste après le champ dans l’ordre de tabulation.
  const desktop = useRef<HTMLDivElement>(null);

  return (
    <>
      <div ref={desktop} className="ml-auto hidden min-w-0 max-w-sm flex-1 md:block">
        <SearchField portal={desktop} />
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger
          aria-label={searchLabel}
          render={<Button type="button" variant="ghost" size="icon" className="ml-auto size-10 rounded-full md:hidden" />}
        >
          <Search className="size-5" aria-hidden="true" />
        </DialogTrigger>
        <DialogContent
          initialFocus={input}
          className="top-3 grid-cols-[minmax(0,1fr)] translate-y-0 gap-2 rounded-2xl border p-2 sm:max-w-md [&>[data-slot=dialog-close]]:size-10"
        >
          <DialogTitle className="sr-only">{searchLabel}</DialogTitle>
          <SearchField mobile={{ input, close: () => setOpen(false) }} />
        </DialogContent>
      </Dialog>
    </>
  );
}
