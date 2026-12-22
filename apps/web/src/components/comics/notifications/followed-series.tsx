import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import { usePaginatedQuery } from "convex/react";
import { BookOpen } from "lucide-react";
import { useEffect } from "react";
import { ComicLoadMore } from "@/components/comics/comic-layout";
import { SeriesAlert } from "@/components/comics/series/series-alert";
import { Thumbnail } from "@/components/thumbnail";
import type { ChapterEmailPreferences } from "@/hooks/use-chapter-emails";

const pageSize = 12;

export function FollowedSeries({ preferences }: { preferences: ChapterEmailPreferences }) {
  const { results, status, loadMore } = usePaginatedQuery(api.chapterAlerts.followedSeries, {}, { initialNumItems: pageSize });
  const paused = !preferences.enabled || !preferences.verified;

  // Une page entière peut ne contenir que des séries retirées du catalogue.
  useEffect(() => {
    if (!results.length && status === "CanLoadMore") loadMore(pageSize);
  }, [results.length, status, loadMore]);

  return (
    <>
      <div className="overflow-hidden rounded-lg border bg-card">
        {!results.length ? (
          <div className="space-y-2 p-6 text-center text-sm text-muted-foreground" role="status">
            {status === "Exhausted" ? (
              <>
                <p>Vous ne suivez encore aucune série.</p>
                <Link to="/decouvrir" search={{ vue: "series" }} className="inline-block font-semibold text-primary hover:underline">
                  Découvrir les séries
                </Link>
              </>
            ) : "Chargement des séries suivies…"}
          </div>
        ) : (
          <ul aria-label="Séries suivies" className="divide-y">
            {results.map(({ _id, title, creator, cover, own, subscribed }) => (
              <li key={_id} className="flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6">
                <Link to="/series/$seriesId" params={{ seriesId: _id }}
                  className="group flex min-w-0 flex-1 items-center gap-3 rounded-sm sm:gap-4">
                  <Thumbnail src={cover} className="h-14 w-[42px] rounded-sm bg-muted text-muted-foreground"
                    fallback={<BookOpen className="size-4" />} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold group-hover:text-primary sm:text-base">{title}</span>
                    {creator && <span className="block truncate text-[13px] text-muted-foreground">{creator}</span>}
                  </span>
                </Link>
                {own ? (
                  <span className="text-xs text-muted-foreground">Votre série</span>
                ) : (
                  <>
                    <span className="hidden text-[13px] font-medium text-muted-foreground sm:block">
                      {subscribed ? (paused ? "En pause" : "Activée") : "Désactivée"}
                    </span>
                    <SeriesAlert seriesId={_id} seriesTitle={title} preferences={{ ...preferences, subscribed }} />
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {!!results.length && <ComicLoadMore status={status} onMore={() => loadMore(pageSize)} />}
    </>
  );
}
