import { Autocomplete } from "@base-ui/react/autocomplete";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import { comicSearchFilter, normalizeSearchText } from "@my-better-t-app/backend/search-text";
import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { Link, linkOptions } from "@tanstack/react-router";
import type { FunctionReturnType } from "convex/server";
import { ArrowUpRight, BookOpen, Layers3, Plus, Tags, UserRound } from "lucide-react";
import { ProfileAvatar, Thumbnail } from "@/components/thumbnail";
import type { CatalogSearch } from "@/lib/comic/catalog-search";
import { comicSeriesCount } from "@/lib/comic/format";
import { suggestSeriesTags } from "@/lib/comic/series-tag-search";
import { cn } from "@/lib/utils";
import type { TagCounts } from "../series/use-series-tag-counts";

type Suggestions = FunctionReturnType<typeof api.comicSearch.suggestions>;
const topTags = "Tags les plus utilisés";

export function searchGroups(draft: CatalogSearch, counts: TagCounts, suggestions: Suggestions | undefined, pending: boolean, related: boolean) {
  const text = draft.text || draft.query;
  let { series, chapters, creators } = suggestions ?? { series: [], chapters: [], creators: [] };
  if (pending) {
    const { matchesNormalized } = comicSearchFilter(text);
    const matches = (label: string) => matchesNormalized(normalizeSearchText(label));
    series = series.filter(({ title }) => matches(title));
    chapters = chapters.filter(({ title }) => matches(title));
    creators = creators.filter(({ name }) => matches(name));
  }
  const tags = suggestSeriesTags(text, counts);
  return [
    {
      value: "Séries", icon: Layers3, coverSize: "mx-1 h-12 w-9 sm:mx-1.5 sm:h-16 sm:w-12",
      items: series.map(({ _id, title, webtoon, creator, cover }) => ({
        value: _id, label: title, detail: [webtoon && "Webtoon", creator].filter(Boolean).join(" · "), image: cover,
        link: linkOptions({ to: "/series/$seriesId", params: { seriesId: _id } }),
      })),
    },
    {
      value: text ? "Tags" : related ? "Tags associés" : topTags, icon: Tags, coverSize: undefined,
      items: tags.map(({ tag, count }) => ({
        tag, value: `tag:${tag}`, label: tag, detail: comicSeriesCount(count), image: null,
        // Parcourir les suggestions ne doit pas précharger un catalogue par tag survolé.
        link: linkOptions({
          to: "/decouvrir", hash: "series", preload: false,
          search: { ...draft.search, tags: [...draft.tags.values(), draft.pending === "-tag" ? `-${tag}` : tag].join(",") },
        }),
      })),
    },
    {
      value: "Chapitres", icon: BookOpen, coverSize: "h-8 w-16 sm:h-10 sm:w-20",
      items: chapters.map(({ _id, title, series, chapter, cover }) => ({
        value: _id, label: title, image: cover,
        detail: [series, chapter !== undefined && `Ch. ${chapter}`].filter(Boolean).join(" · "),
        link: linkOptions({ to: "/publications/$publicationId", params: { publicationId: _id } }),
      })),
    },
    {
      value: "Créateurs", icon: UserRound, coverSize: null,
      items: creators.map(({ _id, name, chapter, avatar }) => ({
        value: _id, label: name, detail: chapter, image: avatar,
        link: linkOptions({ to: "/createurs/$creatorId", params: { creatorId: _id } }),
      })),
    },
  ].filter((group) => group.items.length > 0);
}

const messages = {
  pending: "Recherche en cours…",
  error: "Recherche indisponible. Réessayez dans un instant.",
  success: "Aucun résultat pour cette recherche.",
};

type Props = {
  groups: ReturnType<typeof searchGroups>;
  status: keyof typeof messages;
  onSelect: () => void;
  onTag: (tag: SeriesTag) => void;
  hideMessage?: boolean;
};

export function SearchResults({ groups, status, onSelect, onTag, hideMessage }: Props) {
  return (
    <>
      <Autocomplete.Status className="px-3 py-3 text-sm text-muted-foreground empty:hidden">
        {!groups.length && !hideMessage && messages[status]}
      </Autocomplete.Status>
      {groups[0]?.value === topTags && (
        <div className="flex items-center justify-between gap-2 px-3 text-xs font-bold">
          <span className="flex items-center gap-2 text-primary">
            <Tags className="size-4 shrink-0" aria-hidden="true" /> {topTags}
          </span>
          <Link to="/tags" preload={false} onClick={onSelect}
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-sm hover:text-primary focus-visible:outline-2 pointer-coarse:min-h-11">
            Collections <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}
      <Autocomplete.List
        aria-busy={status === "pending"}
        className="max-h-[min(70dvh,var(--available-height,55dvh)-1.5rem)] overflow-y-auto overscroll-contain"
      >
        {groups.map(({ value, items, icon: Icon, coverSize }) => (
          <Autocomplete.Group key={value} aria-label={value === topTags ? value : undefined} className="not-first:mt-1 not-first:border-t not-first:pt-1">
            {value !== topTags && (
              <Autocomplete.GroupLabel className="flex items-center gap-2 px-3 py-2 text-xs font-bold text-primary">
                <Icon className="size-4" aria-hidden="true" /> {value}
              </Autocomplete.GroupLabel>
            )}
            {items.map((item) => (
              <Autocomplete.Item
                key={item.value} value={item}
                render={<Link {...item.link} tabIndex={-1} onClick={event => {
                  if ("tag" in item && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                    event.preventDefault();
                    onTag(item.tag);
                  } else onSelect();
                }} />}
                className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-1.5 hover:bg-muted data-highlighted:bg-muted"
              >
                {coverSize ? (
                  <Thumbnail
                    src={item.image}
                    className={cn("rounded-md bg-accent text-accent-foreground ring-1 ring-foreground/5", coverSize)}
                    fallback={<Icon className="size-5" />}
                  />
                ) : coverSize === null ? (
                  <ProfileAvatar name={item.label} src={item.image} className="size-11 text-lg sm:size-14" />
                ) : null}
                <span className={cn("min-w-0 flex-1", coverSize === undefined && "flex items-center justify-between gap-2")}>
                  <span className="block truncate text-sm font-bold">{item.label}</span>
                  {item.detail && <span className="block truncate text-xs text-muted-foreground">{item.detail}</span>}
                </span>
                {"tag" in item
                  ? <Plus aria-hidden="true" className="size-4 shrink-0 text-primary" />
                  : <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
              </Autocomplete.Item>
            ))}
          </Autocomplete.Group>
        ))}
      </Autocomplete.List>
    </>
  );
}
