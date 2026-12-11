import { Link, useNavigate } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { maxSynopsisLength } from "@my-better-t-app/backend/comic-file";
import { usePaginatedQuery } from "convex/react";
import { LoaderCircle, Plus, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ComicRequestError, publishSavedComic, type SavedProject } from "@/lib/comic/cloud";
import { comicPages } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ComicLoading, comicButton } from "../comic-layout";
import { SeriesForm, type NewSeries } from "./series-form";

export function PublishDialog({ project, onClose }: { project: SavedProject | null | undefined; onClose: () => void }) {
  const navigate = useNavigate();
  const { results, status, loadMore } = usePaginatedQuery(api.comicSeries.listMine, project ? {} : "skip", { initialNumItems: 24 });
  const [createdSeries, setCreatedSeries] = useState<NewSeries>();
  const [seriesId, setSeriesId] = useState<Id<"series">>();
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [preparing, setPreparing] = useState<number>();
  const [error, setError] = useState<string>();
  const busy = preparing !== undefined;
  const seriesOptions = createdSeries && !results.some((item) => item._id === createdSeries._id)
    ? [createdSeries, ...results]
    : results;
  const publicationId = project?.publicationId;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!project || publicationId || busy) return;
    setPreparing(0);
    setError(undefined);
    try {
      const { publicationId } = await publishSavedComic(project, { description, seriesId }, setPreparing);
      toast.success(seriesId ? "Chapitre publié." : "BD publiée.");
      await navigate({ to: "/publications/$publicationId", params: { publicationId } });
    } catch (failure) {
      setError(failure instanceof ComicRequestError ? failure.message : "La publication a échoué. Vérifiez que toutes les images du projet s’affichent, puis réessayez.");
    } finally {
      setPreparing(undefined);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto rounded-xl p-5 sm:max-w-lg sm:p-6" showCloseButton={!busy}>
        <DialogHeader className="pr-7">
          <DialogTitle className="text-xl font-extrabold">{creating ? "Créer une série" : publicationId ? "Publication en ligne" : "Publier la BD"}</DialogTitle>
          <DialogDescription className="text-sm wrap-break-word">
            {creating ? "Vous pourrez y publier vos projets sous forme de chapitres." : project ? `${project.title} · ${comicPages(project.pageCount)}` : "Ouverture des options de publication."}
          </DialogDescription>
        </DialogHeader>
        {project === undefined ? <ComicLoading label="Chargement du projet…" /> : !project ? (
          <p role="alert" className="text-sm text-destructive">Ce projet est introuvable.</p>
        ) : publicationId ? (
          <DialogFooter>
            <Link to="/publications/$publicationId" params={{ publicationId }} className={cn(buttonVariants(), comicButton)}>Lire la publication</Link>
          </DialogFooter>
        ) : creating ? (
          <SeriesForm
            onCancel={() => setCreating(false)}
            onCreated={(series) => {
              setCreatedSeries(series);
              setSeriesId(series._id);
              setCreating(false);
            }}
          />
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm leading-6 text-muted-foreground">La version enregistrée de vos planches sera visible dans le catalogue public.</p>
            <div className="space-y-1.5">
              <Label htmlFor="publication-series">Publier comme</Label>
              <select
                id="publication-series"
                className="h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm focus-visible:ring-1 focus-visible:ring-ring"
                value={seriesId ?? ""} disabled={busy}
                onChange={(event) => setSeriesId(seriesOptions.find((series) => series._id === event.target.value)?._id)}
              >
                <option value="">Publication indépendante</option>
                {seriesOptions.map((series) => <option key={series._id} value={series._id}>Chapitre de « {series.title} »</option>)}
              </select>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="ghost" className="rounded-lg text-primary" disabled={busy} onClick={() => setCreating(true)}>
                  <Plus className="size-4" aria-hidden="true" /> Créer une série
                </Button>
                {status === "CanLoadMore" && <Button type="button" variant="ghost" className="rounded-lg" disabled={busy} onClick={() => loadMore(24)}>Plus de séries</Button>}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="publication-description">Résumé de la publication (facultatif)</Label>
              <Textarea id="publication-description" rows={3} maxLength={maxSynopsisLength} value={description} disabled={busy} onChange={(event) => setDescription(event.target.value)} />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {busy && (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                {preparing < project.pageCount ? `Préparation des planches (${preparing}/${project.pageCount})…` : "Envoi de la publication…"}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" className={comicButton} disabled={busy} onClick={onClose}>Annuler</Button>
              <Button type="submit" className={comicButton} disabled={busy}>
                <Send className="size-4" aria-hidden="true" /> {seriesId ? "Publier le chapitre" : "Publier la BD"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
