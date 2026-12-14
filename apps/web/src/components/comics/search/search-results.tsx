import { Autocomplete } from "@base-ui/react/autocomplete";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link, linkOptions } from "@tanstack/react-router";
import type { FunctionReturnType } from "convex/server";
import { ArrowUpRight, BookOpen, Layers3, UserRound } from "lucide-react";

type Suggestions = FunctionReturnType<typeof api.comicSearch.suggestions>;

export function searchGroups({ series, chapters, creators }: Suggestions) {
  return [
    {
      value: "Séries", icon: Layers3,
      items: series.map(({ _id, title, creator }) => ({
        value: _id, label: title, detail: creator,
        link: linkOptions({ to: "/series/$seriesId", params: { seriesId: _id } }),
      })),
    },
    {
      value: "Chapitres", icon: BookOpen,
      items: chapters.map(({ _id, title, series, chapter }) => ({
        value: _id, label: title,
        detail: [series, chapter !== undefined && `Ch. ${chapter}`].filter(Boolean).join(" · "),
        link: linkOptions({ to: "/publications/$publicationId", params: { publicationId: _id } }),
      })),
    },
    {
      value: "Créateurs", icon: UserRound,
      items: creators.map(({ _id, name, chapter }) => ({
        value: _id, label: name, detail: chapter,
        link: linkOptions({ to: "/createurs/$creatorId", params: { creatorId: _id } }),
      })),
    },
  ].filter((group) => group.items.length > 0);
}

const messages = {
  idle: "Saisissez un titre de série, de chapitre ou un nom de créateur.",
  pending: "Recherche en cours…",
  error: "Recherche indisponible. Réessayez dans un instant.",
  success: "Aucun résultat pour cette recherche.",
};

type Props = {
  groups: ReturnType<typeof searchGroups>;
  status: keyof typeof messages;
  onSelect: () => void;
};

export function SearchResults({ groups, status, onSelect }: Props) {
  return (
    <>
      <Autocomplete.Status className="px-3 py-3 text-sm text-muted-foreground empty:hidden">
        {!groups.length && messages[status]}
      </Autocomplete.Status>
      <Autocomplete.List className="max-h-[min(70dvh,var(--available-height,55dvh)-1.5rem)] overflow-y-auto overscroll-contain">
        {groups.map(({ value, items, icon: Icon }) => (
          <Autocomplete.Group key={value} className="not-first:mt-1 not-first:border-t not-first:pt-1">
            <Autocomplete.GroupLabel className="flex items-center gap-2 px-3 py-2 text-xs font-bold text-primary">
              <Icon className="size-4" aria-hidden="true" /> {value}
            </Autocomplete.GroupLabel>
            {items.map((item) => (
              <Autocomplete.Item
                key={item.value} value={item}
                render={<Link {...item.link} tabIndex={-1} onClick={onSelect} />}
                className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 data-highlighted:bg-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{item.label}</span>
                  {item.detail && <span className="block truncate text-xs text-muted-foreground">{item.detail}</span>}
                </span>
                <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </Autocomplete.Item>
            ))}
          </Autocomplete.Group>
        ))}
      </Autocomplete.List>
    </>
  );
}
