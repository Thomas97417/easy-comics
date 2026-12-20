import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvex, usePaginatedQuery } from "convex/react";
import { Archive, Eye, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { comicActionMessage, saveComicDraft, type SavedProject } from "@/lib/comic/cloud";
import { comicPages, comicSequences, formatComicDate, comicTime } from "@/lib/comic/format";
import type { Comic } from "@/lib/comic/model";
import { hasLocalChanges } from "@/lib/comic/storage";
import { recoverImages, versionSource, type ChapterVersion } from "@/lib/comic/versions";
import { ComicDialogContent } from "../comic-dialog";
import { ComicLoading, ComicLoadMore } from "../comic-layout";
import { VersionPreview } from "./version-preview";

type Props = {
  project: SavedProject;
  draft?: Comic;
  modified?: boolean;
  replace?: (comic: Comic, versionId?: string) => Promise<void>;
  onClose: () => void;
};

export function VersionHistory({ project, draft, modified, replace, onClose }: Props) {
  const client = useConvex();
  const { results, loadMore, status } = usePaginatedQuery(api.comics.versions.history, { projectId: project._id }, { initialNumItems: 10 });
  const [preview, setPreview] = useState<ChapterVersion>();
  const [selected, setSelected] = useState<ChapterVersion>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function restore(version: ChapterVersion) {
    setBusy(true);
    setError(undefined);
    try {
      if (!replace && await hasLocalChanges(project)) {
        throw new Error("Ce navigateur contient des modifications locales. Ouvrez l’atelier pour les conserver avant la restauration.");
      }
      if (!replace && version.editable) {
        await client.mutation(api.comicProjects.restore, {
          projectId: project._id, revision: project.revision, versionId: version.id,
        });
      } else {
        const comic = version.editable ? await versionSource(project, version)
        : await recoverImages(project, version.title, await client.query(api.comics.versions.images, {
          projectId: project._id, versionId: version.id,
        }));
        if (replace) await replace(comic, version.editable ? version.id : undefined);
        else await saveComicDraft(comic, project.draftKey, project.revision, true);
      }
      toast.success("Brouillon restauré. La publication reste inchangée.");
      onClose();
    } catch (failure) {
      setError(comicActionMessage(failure, failure instanceof Error ? failure.message : "Restauration impossible. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <ComicDialogContent title="Historique du chapitre" description={project.title} busy={busy} className="sm:max-w-xl">
        {selected ? (
          <div className="grid gap-4 p-5 text-sm">
            <h3 className="font-bold">Restaurer « {selected.title} » en brouillon ?</h3>
            <p>Les planches et le titre actuels seront conservés dans l’historique. La version en ligne et les sorties programmées resteront inchangées.</p>
            {!selected.editable && <p className="text-muted-foreground">Seules les images de cette ancienne publication sont disponibles. Les calques d’origine ne pourront pas être reconstitués.</p>}
            {error && <p role="alert" className="text-destructive">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" className="rounded-md" disabled={busy} onClick={() => setSelected(undefined)}>Annuler</Button>
              <Button className="rounded-md" disabled={busy} onClick={() => void restore(selected)}>
                {busy ? "Restauration…" : "Restaurer en brouillon"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="divide-y px-5">
            {status === "LoadingFirstPage" && <ComicLoading label="Chargement des versions…" />}
            {status === "Exhausted" && !results.length && <p className="py-6 text-sm text-muted-foreground">Les publications et sauvegardes avant remplacement apparaîtront ici.</p>}
            {results.map(item => (
              <section key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="min-w-0 flex-1 basis-44">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                    {item.number ? `Version ${item.number}` : <><Archive className="size-3.5" /> Sauvegarde</>}
                    {item.number && item.number === project.publicationVersion && (project.publicationIsPrivate ? " · Hors ligne" : " · En ligne")}
                  </p>
                  <h3 className="my-1 text-sm font-bold wrap-anywhere">{item.title}</h3>
                  <p className="text-xs text-muted-foreground">
                    {formatComicDate(item.at, true)} à {comicTime.format(item.at)} · {project.webtoon && item.editable
                      ? comicSequences(item.pageCount) : comicPages(item.pageCount)}
                    {item.unavailable ? " · Fichiers indisponibles" : !item.editable && " · Images seules"}
                  </p>
                  {item.description && <p className="mt-1 line-clamp-2 text-xs wrap-anywhere text-muted-foreground">{item.description}</p>}
                </div>
                {!item.unavailable && <div className="flex flex-wrap gap-2">
                  <Button variant="outline" className="rounded-md" onClick={() => setPreview(item)}><Eye /> Comparer</Button>
                  {item.current && !modified
                    ? <span className="self-center text-xs text-muted-foreground">Identique au brouillon</span>
                    : <Button variant="outline" className="rounded-md" onClick={() => { setError(undefined); setSelected(item); }}><RotateCcw /> Restaurer</Button>}
                </div>}
              </section>
            ))}
            <ComicLoadMore status={status} onMore={() => loadMore(10)} />
          </div>
        )}
        {preview && <VersionPreview project={project} version={preview} draft={draft} onClose={() => setPreview(undefined)} />}
      </ComicDialogContent>
    </Dialog>
  );
}
