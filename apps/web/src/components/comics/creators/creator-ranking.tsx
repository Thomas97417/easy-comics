import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, Eye, Trophy } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import { ProfileAvatar } from "@/components/thumbnail";
import { buttonVariants } from "@/components/ui/button";
import type { CreatorPeriod, RankedCreator } from "@/lib/comic/creator-ranking";
import { formatComicViews } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ComicEmpty, ComicLoading, ComicLoadMore, comicButton } from "../comic-layout";
import { DiscoverTabs } from "../discover/discover-tabs";
import type { useCreatorRanking } from "./use-creator-ranking";

const periods = [
  { label: "7 derniers jours", value: undefined },
  { label: "Depuis toujours", value: "global" },
] as const;

export function CreatorRanking({ period, ranking, hasFeature }: {
  period: CreatorPeriod;
  ranking: ReturnType<typeof useCreatorRanking>;
  hasFeature: boolean;
}) {
  const { results, status, loadMore } = ranking;
  const week = period === "week";
  return (
    <section aria-label="Classement des créateurs" aria-busy={status === "LoadingFirstPage"} className={cn(hasFeature && "mt-5 sm:mt-9")}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mb-5">
        <DiscoverTabs />
        <nav aria-label="Période du classement" className="ml-auto flex gap-1 rounded-lg border bg-card p-1 max-md:w-full">
          {periods.map(({ label, value }) => (
            <Link
              key={label} to="/decouvrir" search={{ vue: "createurs", periode: value }} resetScroll={false}
              activeOptions={{ exact: true, includeSearch: true }}
              className="flex min-h-9 flex-1 items-center justify-center rounded-md px-2 text-xs font-semibold whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground sm:px-4 sm:text-sm"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      {status === "LoadingFirstPage" ? <ComicLoading label="Chargement du classement…" /> : results.length ? (
        <ol data-discover-results="" className="divide-y overflow-hidden rounded-xl border bg-card">
          {results.map((creator) => <CreatorRow key={creator._id} creator={creator} />)}
        </ol>
      ) : (
        <ComicEmpty
          icon={Trophy}
          title={week ? "Aucune vue ces sept derniers jours" : "Le classement attend ses premières lectures"}
          detail="Le classement prend en compte les vues des chapitres publics."
          action={(
            <Link
              to="/decouvrir" search={week ? { vue: "createurs", periode: "global" } : { vue: "series" }}
              className={cn(buttonVariants({ variant: "brand" }), comicButton)}
            >
              {week ? "Voir le classement général" : "Découvrir les séries"} <ArrowRight aria-hidden="true" />
            </Link>
          )}
        />
      )}
      <ComicLoadMore status={status} onMore={loadMore} />
    </section>
  );
}

function CreatorRow({ creator }: { creator: RankedCreator }) {
  const { _id, name, avatar, rank, series, viewCount } = creator;
  return (
    <li value={rank}>
      <Link
        to="/createurs/$creatorId" params={{ creatorId: _id }}
        className="group flex min-h-20 items-center gap-2.5 px-3 py-3 hover:bg-muted/50 focus-visible:-outline-offset-2 sm:min-h-24 sm:gap-4 sm:px-6"
      >
        <span className={cn(
          "comic-type grid size-7 shrink-0 place-items-center text-xl tabular-nums sm:mr-2 sm:size-10 sm:text-2xl",
          rank === 1 ? "-rotate-3 rounded-sm bg-brand text-brand-foreground shadow-[2px_2px_0_var(--foreground)]" : "text-muted-foreground",
        )}>
          {rank}
        </span>
        <ProfileAvatar name={name} src={avatar} className="size-10 bg-brand/15 text-primary ring-1 ring-foreground/10 sm:size-12 sm:text-lg" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-bold group-hover:text-primary sm:text-lg">{name}</h3>
          {series.length > 0 && (
            <p className="mt-1 truncate text-sm text-muted-foreground">{series.map(({ title }) => title).join(" · ")}</p>
          )}
        </div>
        <div className="hidden -space-x-3 sm:flex">
          {series.map((work) => work.cover && (
            <img key={work._id} alt="" src={work.cover} loading="lazy" className="h-16 w-12 rounded-md border-2 border-card object-cover" />
          ))}
        </div>
        <span className="flex items-center justify-end gap-1.5 text-xs font-semibold tabular-nums sm:min-w-28 sm:text-sm">
          <Eye aria-hidden="true" className="size-4 text-brand" /><CompactCount count={viewCount} format={formatComicViews} />
        </span>
        <ArrowUpRight aria-hidden="true" className="hidden size-5 group-hover:text-primary sm:block" />
      </Link>
    </li>
  );
}
