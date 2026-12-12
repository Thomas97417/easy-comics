import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, usePaginatedQuery } from "convex/react";
import { ChevronRight, Layers3, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { comicChapters } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ComicLoading, ComicLoadMore } from "../comic-layout";
import { EmptyCollection, publishButton, SectionHeading } from "./creation-ui";
import { SeriesArt } from "./series-art";
import { SeriesForm } from "./series-form";

export function MySeries() {
  const { isAuthenticated } = useConvexAuth();
  const { results, status, loadMore } = usePaginatedQuery(api.comicSeries.listMine,
    isAuthenticated ? {} : "skip", { initialNumItems: 12 });
  const [creating, setCreating] = useState(false);
  const loading = status === "LoadingFirstPage";
  const create = (
    <Button
      type="button" className={cn(publishButton, "gap-1.5 px-4")} disabled={!isAuthenticated}
      onClick={() => setCreating(true)}
    >
      <Plus className="size-4" strokeWidth={3} aria-hidden="true" /> Créer une série
    </Button>
  );

  return (
    <section aria-labelledby="own-series" className="min-w-0 space-y-4">
      <SectionHeading id="own-series" title="Mes séries" icon={Layers3} count={loading ? undefined : results.length} more={status !== "Exhausted"} />
      {loading ? <ComicLoading label="Chargement de vos séries…" /> : results.length ? (
        <div className="creation-panel overflow-hidden rounded-lg bg-card">
          <ul className="divide-y">
            {results.map((series) => (
              <li key={series._id} className="group relative flex items-center gap-4 px-4 py-3 has-[a]:hover:bg-accent has-[a]:hover:text-accent-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-inset">
                <span className="grid aspect-[3/4] w-11 shrink-0 -rotate-3 place-items-center overflow-hidden rounded-[4px] border-2 border-(--site-ink) bg-(--site-blue) text-(--site-ink) shadow-[2px_2px_var(--site-shadow)] motion-safe:transition-transform motion-safe:group-hover:rotate-0">
                  {series.cover
                    ? <img src={series.cover} alt="" className="size-full min-h-0 object-cover object-top" loading="lazy" />
                    : <Layers3 className="size-5" aria-hidden="true" />}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 title={series.title} className="text-base leading-tight font-extrabold tracking-tight wrap-anywhere">
                    {series.chapterCount ? (
                      <Link to="/series/$seriesId" params={{ seriesId: series._id }} className="flex items-center gap-2 after:absolute after:inset-0">
                        <span className="line-clamp-2 min-w-0 flex-1">{series.title}</span><ChevronRight className="size-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                      </Link>
                    ) : <span className="line-clamp-2">{series.title}</span>}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">{comicChapters(series.chapterCount)}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex justify-center border-t-2 border-(--site-ink) bg-muted/50 p-4 pb-5">{create}</div>
        </div>
      ) : (
        <EmptyCollection title="Aucune série" detail="Réunissez les chapitres d’une même histoire." art={<SeriesArt />}>
          {create}
        </EmptyCollection>
      )}
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
      {creating && (
        <SeriesForm
          onCancel={() => setCreating(false)}
          onCreated={() => {
            toast.success("Série créée.");
            setCreating(false);
          }}
        />
      )}
    </section>
  );
}
