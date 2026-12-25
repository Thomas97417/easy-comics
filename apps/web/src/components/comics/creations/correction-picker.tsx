import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { usePaginatedQuery } from "convex/react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { ComicDialogContent } from "../comic-dialog";
import { ComicLoading, ComicLoadMore } from "../comic-layout";

export function CorrectionPicker({ series, onSelect, onBack }: {
  series: Pick<OwnedSeries, "_id" | "title">; onSelect: (id: string) => void; onBack: () => void;
}) {
  const { results, loadMore, status } = usePaginatedQuery(api.comicSeries.studioChapters,
    { seriesId: series._id }, { initialNumItems: 20 });
  return (
    <Dialog open onOpenChange={open => { if (!open) onBack(); }}>
      <ComicDialogContent title="Quel chapitre corriger ?" description={series.title}>
        <div className="grid gap-3 p-5 text-sm">
          <p>Le chapitre choisi s’ouvrira dans l’atelier. Vous pourrez vérifier le remplacement avant de le confirmer.</p>
          {status === "LoadingFirstPage" && <ComicLoading label="Chargement des chapitres…" />}
          {results.map(item => (
            <Button key={item.projectId} variant="outline" className="h-auto min-w-0 justify-start rounded-md p-3 text-left"
              onClick={() => onSelect(item.projectId)}>
              <span className="shrink-0">Ch. {item.chapter}</span>
              <span className="truncate">{item.title}</span>
              {item.isPrivate && <span className="text-xs text-muted-foreground">Hors ligne</span>}
              <ChevronRight className="ml-auto" />
            </Button>
          ))}
          {!results.length && status === "Exhausted" && <p>Aucun chapitre modifiable dans cette série.</p>}
          <ComicLoadMore status={status} onMore={() => loadMore(20)} />
          <Button variant="ghost" onClick={onBack}>Retour</Button>
        </div>
      </ComicDialogContent>
    </Dialog>
  );
}
