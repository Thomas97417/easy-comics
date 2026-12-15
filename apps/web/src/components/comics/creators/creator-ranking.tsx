import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { ArrowRight, ArrowUpRight, Eye, Trophy } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import { buttonVariants } from "@/components/ui/button";
import { useRouteList } from "@/hooks/use-route-list";
import { creatorRanking } from "@/lib/comic/route-lists";
import { formatComicViews } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ComicEmpty, ComicLoading, ComicLoadMore, comicButton } from "../comic-layout";
import { CreatorArt } from "./creator-art";

type RankedCreator = FunctionReturnType<typeof api.comicCreators.ranking>["page"][number];
const periods = [
  { label: "7 derniers jours", value: undefined },
  { label: "Depuis toujours", value: "global" },
] as const;

export function CreatorRanking({ period }: { period: "week" | "all" }) {
  const { results, status, loadMore } = useRouteList(creatorRanking, { period });
  const week = period === "week";
  return (
    <section aria-labelledby="creator-ranking" className="space-y-5 border-t pt-6 sm:pt-8 lg:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id="creator-ranking" className="comic-type section-title text-[clamp(1.5rem,3.8vw,2.65rem)]">
          Classement des créateurs
        </h2>
        <nav aria-label="Période du classement" className="flex gap-1 rounded-lg border bg-card p-1 max-sm:w-full">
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
        <RankingList creators={results} />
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

function RankingList({ creators }: { creators: RankedCreator[] }) {
  // Les ex æquo conservent le même rang, même à la jonction de deux pages.
  let rank = 0;
  return (
    <ol className="space-y-3">
      {creators.map((creator, index) => {
        if (creator.viewCount !== creators[index - 1]?.viewCount) rank = index + 1;
        return (
          <li key={creator._id} value={rank}>
            {index === 0
              ? <LeadingCreator creator={creator} tied={creator.viewCount === creators[1]?.viewCount} />
              : <CreatorRow creator={creator} rank={rank} />}
          </li>
        );
      })}
    </ol>
  );
}

function LeadingCreator({ creator, tied }: { creator: RankedCreator; tied: boolean }) {
  return (
    <div className="grid items-center gap-8 overflow-hidden rounded-xl border bg-card p-5 sm:p-8 md:grid-cols-2 lg:px-12 lg:py-10">
      <div className="min-w-0">
        <p className="comic-type inline-flex -rotate-3 items-center gap-2 rounded-sm border border-brand-foreground bg-brand px-3 py-1.5 text-xl text-brand-foreground shadow-[2px_2px_0_var(--foreground)]">
          <Trophy aria-hidden="true" className="size-5" /> N° 1{tied && " ex æquo"}
        </p>
        <h3 className="comic-type mt-4 text-[clamp(2.5rem,5vw,4.5rem)] wrap-anywhere">
          <Link to="/createurs/$creatorId" params={{ creatorId: creator._id }} className="hover:text-primary">{creator.name}</Link>
        </h3>
        <p className="mt-2 flex items-center gap-2 font-semibold tabular-nums">
          <Eye aria-hidden="true" className="size-5 text-brand" /> <CompactCount count={creator.viewCount} format={formatComicViews} />
        </p>
        <p className="mt-3 line-clamp-2 text-sm leading-6 wrap-anywhere text-muted-foreground">
          {creator.bio || creator.series.map(({ title }) => title).join(" · ")}
        </p>
        <Link
          to="/createurs/$creatorId" params={{ creatorId: creator._id }}
          className={cn(buttonVariants({ variant: "brand" }), comicButton, "mt-5")}
        >
          Voir le profil <ArrowRight aria-hidden="true" />
        </Link>
      </div>
      <CreatorArt series={creator.series} />
    </div>
  );
}

function CreatorRow({ creator, rank }: { creator: RankedCreator; rank: number }) {
  return (
    <Link
      to="/createurs/$creatorId" params={{ creatorId: creator._id }}
      className="group flex items-center gap-3 rounded-xl border bg-card px-3 py-4 hover:border-primary/45 sm:gap-6 sm:px-6"
    >
      <span className="comic-type min-w-8 text-center text-xl text-muted-foreground sm:min-w-12 sm:text-3xl">{rank}</span>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-base font-bold group-hover:text-primary sm:text-lg">{creator.name}</h3>
        <p className="mt-1 truncate text-sm text-muted-foreground">{creator.series.map(({ title }) => title).join(" · ")}</p>
      </div>
      <div className="hidden -space-x-3 sm:flex">
        {creator.series.map(({ _id, cover }) => cover && (
          <img key={_id} alt="" src={cover} loading="lazy" className="h-16 w-12 rounded-md border-2 border-card object-cover" />
        ))}
      </div>
      <span className="flex items-center justify-end gap-1.5 text-xs font-semibold tabular-nums sm:min-w-28 sm:text-sm">
        <Eye aria-hidden="true" className="size-4 text-brand" /><CompactCount count={creator.viewCount} format={formatComicViews} />
      </span>
      <ArrowUpRight aria-hidden="true" className="hidden size-5 group-hover:text-primary sm:block" />
    </Link>
  );
}
