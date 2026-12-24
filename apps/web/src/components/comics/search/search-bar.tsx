import { Autocomplete } from "@base-ui/react/autocomplete";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Search, X } from "lucide-react";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { catalogTokenLabel, type CatalogSearch } from "@/lib/comic/catalog-search";
import { cn } from "@/lib/utils";

export const searchLabel = "Rechercher une série, un tag, un chapitre ou un créateur";

type Props = {
  input: RefObject<HTMLInputElement | null>;
  clear: RefObject<HTMLButtonElement | null>;
  chips: string[];
  draft: CatalogSearch;
  pending: boolean;
  mobile: boolean;
  remove: (index: number) => void;
  close: () => void;
};

export function SearchBar({ input, clear, chips, draft, pending, mobile, remove, close }: Props) {
  const submit = useRef<HTMLAnchorElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const keyboardChoice = useRef(false);
  useLayoutEffect(() => {
    keyboardChoice.current = false;
    if (field.current) field.current.scrollTop = field.current.scrollHeight;
  }, [chips, draft]);

  return (
    <Autocomplete.InputGroup
      role="search" aria-live="polite" aria-relevant="additions removals"
      className={cn(
        "flex min-w-0 items-center gap-1.5 rounded-[1.4rem] border border-input bg-muted/50 py-1 pr-1 pl-3 transition-colors",
        "focus-within:border-foreground focus-within:bg-background focus-within:ring-2 focus-within:ring-ring/20",
        mobile && "mr-11",
      )}
    >
      <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <div ref={field} className="flex max-h-32 min-w-0 flex-1 flex-wrap items-center gap-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
        {chips.map((token, index) => {
          const label = catalogTokenLabel(token);
          return (
            <Button
              key={token + index} type="button" variant="ghost" aria-label={`Retirer ${label}`}
              onMouseDown={event => event.preventDefault()} onClick={() => remove(index)}
              className="h-auto min-h-7 max-w-full gap-1.5 rounded-full bg-accent py-1 pr-1.5 pl-2.5 text-[13px] font-semibold whitespace-normal text-accent-foreground hover:bg-accent/70 pointer-coarse:min-h-9"
            >
              <span className="min-w-0 wrap-anywhere">{label}</span>
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          );
        })}
        <Autocomplete.Input
          ref={input} aria-label={searchLabel} placeholder={chips.length ? "Autre tag…" : "Titre, tag, créateur…"}
          maxLength={2048} autoComplete="off" enterKeyHint="search"
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Backspace" && chips.length && !event.currentTarget.value) {
              event.preventBaseUIHandler();
              event.preventDefault();
              if (!event.repeat) remove(chips.length - 1);
              return;
            }
            if (event.key === "ArrowDown" || event.key === "ArrowUp") keyboardChoice.current = true;
            if (event.key === "Escape") keyboardChoice.current = false;
            if (event.key !== "Enter") return;
            // Une commande complète doit pouvoir être validée sans choisir de suggestion.
            if (draft.ready && !(keyboardChoice.current && event.currentTarget.hasAttribute("aria-activedescendant"))) {
              event.preventBaseUIHandler();
              event.preventDefault();
              submit.current?.click();
            } else if (pending) {
              event.preventBaseUIHandler();
            }
          }}
          render={<Input className="h-8 w-0 flex-[1_1_5.25rem] border-0 bg-transparent px-1 text-base focus-visible:ring-0 md:text-sm dark:bg-transparent pointer-coarse:h-9 pointer-coarse:basis-24" />}
        />
      </div>
      <Autocomplete.Clear
        ref={clear} keepMounted className={state => state.visible ? "" : "hidden"}
        aria-label="Effacer la recherche"
        render={<Button type="button" variant="ghost" size="icon" className="rounded-full text-muted-foreground" />}
      >
        <X aria-hidden="true" className="size-4" />
      </Autocomplete.Clear>
      {draft.ready && (
        <Link ref={submit} to="/decouvrir" search={draft.search} hash="series" preload={false} onClick={close}
          aria-label="Voir les séries" title="Voir les séries"
          className={cn(buttonVariants({ size: "icon" }), "rounded-full pointer-coarse:size-9")}
        >
          <ArrowRight aria-hidden="true" className="size-4.5" />
        </Link>
      )}
    </Autocomplete.InputGroup>
  );
}
