import { Link, useNavigate } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { ChevronRight, Layers3, Plus, Tags } from "lucide-react";
import { useState } from "react";
import { CompactCount } from "@/components/compact-count";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useRouteList } from "@/hooks/use-route-list";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { ownSeries } from "@/lib/comic/route-lists";
import { comicEpisodes, comicChapters, comicStatsTitle } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ComicEmpty, ComicLoading, ComicLoadMore } from "../comic-layout";
import { publishButton, SectionHeading } from "./creation-ui";
import { ReleaseCalendar } from "./release-calendar";
import { SeriesForm } from "./series-form";

export function MySeries({ count }: { count?: number }) {
  const { isAuthenticated } = useConvexAuth();
  const { results, status, loadMore } = useRouteList(ownSeries, isAuthenticated ? {} : "skip");
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<"create" | OwnedSeries>();
  const loading = status === "LoadingFirstPage";
  const create = (
    <Button
      type="button" className={cn(publishButton, "gap-1.5 px-4")} disabled={!isAuthenticated}
      onClick={() => setDialog("create")}
    >
      <Plus className="size-4" strokeWidth={3} aria-hidden="true" /> Créer une série
    </Button>
  );

  return (
    <section aria-labelledby="own-series" className="min-w-0 space-y-5">
      <ReleaseCalendar />
      <SectionHeading id="own-series" title="Mes séries" count={count} />
      {loading ? <ComicLoading label="Chargement de vos séries…" /> : results.length ? (
        <div className="overflow-hidden rounded-lg border bg-card">
          <ul className="divide-y">
            {results.map((series) => (
              <li key={series._id} className="group relative flex items-center gap-4 px-4 py-3 has-[a]:hover:bg-accent has-[a]:hover:text-accent-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-inset">
                <span className="grid aspect-[3/4] w-11 shrink-0 place-items-center overflow-hidden rounded-sm bg-muted text-muted-foreground">
                  {series.cover
                    ? <img src={series.cover} alt="" className="size-full min-h-0 object-cover object-top" loading="lazy" />
                    : <Layers3 className="size-5" aria-hidden="true" />}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 title={series.title} className="text-base leading-tight font-bold tracking-tight wrap-anywhere">
                    {series.publishedChapterCount ? (
                      <Link
                        to="/series/$seriesId" params={{ seriesId: series._id }}
                        title={comicStatsTitle({ chapterCount: series.chapterCount })}
                        className="flex items-center gap-2 after:absolute after:inset-0"
                      >
                        <span className="line-clamp-2 min-w-0 flex-1">{series.title}</span><ChevronRight className="size-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                      </Link>
                    ) : <span className="line-clamp-2">{series.title}</span>}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {series.webtoon && "Webtoon · "}<CompactCount count={series.chapterCount} format={series.webtoon ? comicEpisodes : comicChapters} />
                  </p>
                  <Button
                    type="button" variant="link" aria-label={`Modifier la série ${series.title}`}
                    onClick={() => setDialog(series)} className="relative mt-0.5 h-auto min-h-7 max-w-full px-0 text-left whitespace-normal"
                  >
                    <Tags aria-hidden="true" className="size-3.5" />
                    {series.tags?.length ? series.tags.join(" · ") + " · " : ""}Modifier la série
                  </Button>
                  <Button type="button" className="relative mt-1 flex h-auto whitespace-normal text-left text-xs" variant="outline"
                    onClick={() => void navigate({ to: "/atelier", search: {
                      brouillon: crypto.randomUUID(), serie: series._id, webtoon: series.webtoon,
                    } })}>
                    <Plus className="size-4" />
                    {series.webtoon ? "Créer l’épisode" : "Créer le chapitre"} {series.chapterCount + 1}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex justify-center border-t p-4">{create}</div>
        </div>
      ) : (
        <ComicEmpty icon={Layers3} title="Aucune série" detail="Réunissez les chapitres d’une même histoire." action={create} />
      )}
      <ComicLoadMore status={status} onMore={loadMore} />
      {dialog && (
        <SeriesForm
          series={dialog === "create" ? undefined : dialog}
          onCancel={() => setDialog(undefined)}
          onSaved={() => {
            toast.success(dialog === "create" ? "Série créée." : "Série mise à jour.");
            setDialog(undefined);
          }}
        />
      )}
    </section>
  );
}
