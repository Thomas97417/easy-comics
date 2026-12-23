import { seriesStatuses } from "@my-better-t-app/backend/series-tags";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Tags, X } from "lucide-react";
import type { RefObject } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { CatalogSearch } from "@/lib/comic/catalog-search";
import { cn } from "@/lib/utils";

type Props = {
  draft: CatalogSearch;
  update: (value: string) => void;
  close: () => void;
  submit: RefObject<HTMLAnchorElement | null>;
};

export function SearchFilters({ draft, update, close, submit }: Props) {
  const { tokens, pending, error, ready } = draft;
  const numeric = pending === "chapitres" || pending === "pages";
  const choices = numeric ? [">=", "<=", "="] : pending === "statut" ? seriesStatuses : ["tag:", "-tag:", "chapitres:", "pages:", "statut:"];
  function insert(choice: string) {
    const next = numeric ? pending + ":" + choice : pending === "statut" ? `statut:"${choice}" ` : choice;
    update([...tokens, next].join(" "));
  }
  return (
    <div className="space-y-2 border-b p-2.5 text-sm" onMouseDown={event => event.preventDefault()}>
      {tokens.length > 0 && <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtres de recherche">
        {tokens.map((token, i) => <Button key={i} size="sm" variant="secondary" className="rounded-md"
          aria-label={`Retirer ${token}`} onClick={() => update(tokens.filter((_, n) => n !== i).join(" "))}>
          {token.replaceAll('"', "")} <X className="size-3" />
        </Button>)}
      </div>}
      {ready && <Link ref={submit} to="/decouvrir" search={draft.search} hash="series" preload={false} onClick={close}
        className={cn(buttonVariants(), "w-full rounded-lg font-semibold")}>Voir les séries <ArrowRight /></Link>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-muted-foreground">
          {numeric ? "Comparer puis saisir le nombre" : pending === "statut" ? "Choisir un statut" : "Ajouter un filtre"}
        </span>
        <Link to="/tags" preload={false} onClick={close} className="inline-flex items-center gap-1 py-1 font-bold hover:text-primary">
          <Tags className="size-3.5" /> Tous les tags
        </Link>
      </div>
      <div className="flex flex-wrap gap-1">
        {choices.map(choice => <Button key={choice} size="sm" variant="outline" type="button"
          className="h-8 rounded-md px-2 text-xs" onClick={() => insert(choice)}>{choice}</Button>)}
      </div>
      {pending === "pages" && <p className="text-xs text-muted-foreground">Total des pages publiques de la série, hors webtoons.</p>}
    </div>
  );
}
