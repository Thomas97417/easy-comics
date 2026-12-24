import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Search, TrendingUp } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { comicSeriesCount, formatComicViews } from "@/lib/comic/format";
import { searchSeriesTags } from "@/lib/comic/series-tag-search";
import { tagSlug, type TagSummary } from "@/lib/comic/tag-directory";
import { cn } from "@/lib/utils";
import { ComicPageIntro, comicWidth } from "../comic-layout";

const sorts = ["Nombre de séries", "Lectures sur 7 jours", "A à Z"] as const;

export function TagDirectory({ items }: { items: TagSummary[] }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<typeof sorts[number]>(sorts[0]);
  const matching = new Set(searchSeriesTags(query).flatMap(group => [...group.tags]));
  const results = items.filter(row => matching.has(row.tag));
  const popular = items.filter(row => row.views > 0).sort((a, b) => b.views - a.views).slice(0, 3);
  if (sort === sorts[1]) results.sort((a, b) => b.views - a.views);
  if (sort === sorts[2]) results.sort((a, b) => a.tag.localeCompare(b.tag, "fr"));
  return (
    <main>
      <ComicPageIntro title="Collections">
        <p className="max-w-xl text-pretty text-muted-foreground">Retrouvez les séries par genre, thème ou personnage.</p>
      </ComicPageIntro>
      <div className={cn(comicWidth, "space-y-10 py-8 sm:py-12")}>
        {popular.length > 0 && <section>
          <h2 className="comic-type section-title mb-4 flex items-center gap-2 text-2xl text-balance sm:text-3xl">
            <TrendingUp className="text-primary" /> Les plus lues sur 7 jours
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {popular.map(({ tag, views }, i) => (
              <Link key={tag} to="/tags/$slug" params={{ slug: tagSlug(tag) }} preload={false}
                className="group flex items-center gap-4 rounded-xl border bg-accent px-5 py-4 text-accent-foreground hover:border-primary">
                <span className="comic-type text-4xl text-primary">0{i+1}</span>
                <span className="min-w-0 flex-1"><strong className="block text-lg">{tag}</strong>
                  <span className="text-sm">{formatComicViews(views)}</span>
                </span>
                <ArrowUpRight className="size-5 transition-transform group-hover:translate-x-0.5" />
              </Link>
            ))}
          </div>
        </section>}
        <section>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <h2 className="comic-type section-title text-2xl sm:text-3xl">Toutes les collections <span className="text-primary">({results.length})</span></h2>
            <label className="relative max-sm:w-full">
              <Search className="absolute top-3 left-3 size-4 text-muted-foreground" />
              <Input value={query} onChange={e => setQuery(e.target.value)} type="search" aria-label="Rechercher une collection"
                className="h-10 rounded-lg pl-9 sm:w-72" placeholder="Rechercher une collection…" />
            </label>
          </div>
          <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Trier les collections">
            {sorts.map(label => <Button key={label} type="button" onClick={() => setSort(label)} aria-pressed={sort === label}
              className="rounded-lg" variant={sort === label ? "secondary" : "outline"}>{label}</Button>)}
          </div>
          <div className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            {results.map(({ tag, count, views }) => (
              <Link key={tag} to="/tags/$slug" params={{ slug: tagSlug(tag) }} preload={false}
                className="flex items-center justify-between gap-3 border-b py-4 hover:text-primary">
                <strong className="text-sm">{tag}</strong>
                <span className="text-right text-sm text-muted-foreground">
                  {sort === sorts[1] && <span className="block text-foreground">{formatComicViews(views)}</span>}
                  {comicSeriesCount(count)}
                </span>
              </Link>
            ))}
          </div>
          {!results.length && <p role="status" className="py-6 text-muted-foreground">{items.length ? "Aucune collection ne correspond à cette recherche." : "Aucune collection pour le moment."}</p>}
        </section>
      </div>
    </main>
  );
}
