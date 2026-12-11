import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, usePaginatedQuery } from "convex/react";
import { ChevronRight, Layers3, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { comicChapters } from "@/lib/comic/format";
import { ComicEmpty, ComicLoading, ComicLoadMore, comicButton } from "../comic-layout";
import { SeriesForm } from "./series-form";

export function MySeries() {
  const { isAuthenticated } = useConvexAuth();
  const { results, status, loadMore } = usePaginatedQuery(api.comicSeries.listMine,
    isAuthenticated ? {} : "skip", { initialNumItems: 12 });
  const [creating, setCreating] = useState(false);
  return (
    <section aria-labelledby="own-series" className="min-w-0 space-y-3">
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-2">
        <h2 id="own-series" className="text-xl font-extrabold">Mes séries</h2>
        <Button type="button" variant="outline" className={comicButton} disabled={!isAuthenticated} onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden="true" /> Créer une série
        </Button>
      </div>
      {status === "LoadingFirstPage" ? <ComicLoading label="Chargement de vos séries…" /> : results.length ? (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {results.map((series) => (
            <li key={series._id} className="space-y-1 p-3.5">
              <div className="flex items-start gap-2.5">
                <Layers3 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  {series.chapterCount ? (
                    <Link to="/series/$seriesId" params={{ seriesId: series._id }} className="flex items-center gap-2 text-sm font-bold wrap-break-word hover:underline">
                      <span className="min-w-0 flex-1">{series.title}</span><ChevronRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    </Link>
                  ) : <p className="text-sm font-bold wrap-break-word">{series.title}</p>}
                  <p className="mt-0.5 text-xs text-muted-foreground">{comicChapters(series.chapterCount)}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : <ComicEmpty icon={Layers3} title="Aucune série" detail="Regroupez plusieurs publications en chapitres." />}
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
      {creating && (
        <Dialog open onOpenChange={setCreating}>
          <DialogContent className="rounded-xl p-5 sm:max-w-md sm:p-6">
            <DialogHeader className="pr-6">
              <DialogTitle className="text-xl font-extrabold">Créer une série</DialogTitle>
              <DialogDescription className="text-sm">Choisissez cette série lors de la publication de vos chapitres.</DialogDescription>
            </DialogHeader>
            <SeriesForm
              onCancel={() => setCreating(false)}
              onCreated={() => {
                toast.success("Série créée.");
                setCreating(false);
              }}
            />
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
