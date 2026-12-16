import { useConvexAuth } from "convex/react";
import { Layers3, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useRouteList } from "@/hooks/use-route-list";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { ownSeries } from "@/lib/comic/route-lists";
import { ComicEmpty, ComicLoading, ComicLoadMore } from "../comic-layout";
import { SectionHeading } from "./creation-ui";
import { ReleaseCalendar } from "./release-calendar";
import { OwnedSeriesCard } from "./series-card";
import { SeriesForm } from "./series-form";

export function MySeries({ count }: { count?: number }) {
  const { isAuthenticated } = useConvexAuth();
  const { results, status, loadMore } = useRouteList(ownSeries, isAuthenticated ? {} : "skip");
  const [dialog, setDialog] = useState<"create" | OwnedSeries>();
  const loading = status === "LoadingFirstPage";

  return (
    <section aria-labelledby="own-series" className="@container/series min-w-0 space-y-5">
      <ReleaseCalendar />
      <SectionHeading id="own-series" title="Mes séries" count={count}>
        <Button
          type="button" variant="secondary" disabled={!isAuthenticated} onClick={() => setDialog("create")}
          className="ml-auto h-10 rounded-lg px-3 text-[13px] font-semibold"
        >
          <Plus strokeWidth={2.5} aria-hidden="true" />
          <span>Créer<span className="@max-[20rem]/series:sr-only"> une série</span></span>
        </Button>
      </SectionHeading>
      {loading ? <ComicLoading label="Chargement de vos séries…" /> : results.length ? (
        <ul className="grid gap-3 @min-[41rem]/series:grid-cols-2">
          {results.map((series) => <OwnedSeriesCard key={series._id} series={series} onEdit={setDialog} />)}
        </ul>
      ) : (
        <ComicEmpty icon={Layers3} title="Aucune série" detail="Réunissez les chapitres d’une même histoire." />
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
