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
import { creationButton, EmptyCollection, SectionHeading } from "./creation-ui";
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
      type="button" className={cn(creationButton, "gap-1.5 px-4")} disabled={!isAuthenticated}
      onClick={() => setCreating(true)}
    >
      <Plus className="size-4" strokeWidth={3} aria-hidden="true" /> Créer une série
    </Button>
  );

  return (
    <section aria-labelledby="own-series" className="min-w-0 space-y-4">
      <SectionHeading id="own-series" title="Mes séries" count={loading ? undefined : results.length} more={status !== "Exhausted"} />
      {loading ? <ComicLoading label="Chargement de vos séries…" /> : results.length ? (
        <div className="creation-panel overflow-hidden rounded-2xl bg-card">
          <ul className="divide-y">
            {results.map((series) => (
              <li key={series._id} className="relative flex items-center gap-3 p-4 has-[a]:hover:bg-muted">
                <span className="grid size-10 shrink-0 -rotate-6 place-items-center rounded-lg border-2 border-(--site-ink) bg-[#d5bbff] text-[#261636] shadow-[1px_2px_0_var(--site-ink)]">
                  <Layers3 className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 title={series.title} className="text-sm font-extrabold wrap-anywhere">
                    {series.chapterCount ? (
                      <Link to="/series/$seriesId" params={{ seriesId: series._id }} className="flex items-center gap-2 after:absolute after:inset-0">
                        <span className="line-clamp-2 min-w-0 flex-1">{series.title}</span><ChevronRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
                      </Link>
                    ) : <span className="line-clamp-2">{series.title}</span>}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">{comicChapters(series.chapterCount)}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex justify-center border-t p-4 pb-5">{create}</div>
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
