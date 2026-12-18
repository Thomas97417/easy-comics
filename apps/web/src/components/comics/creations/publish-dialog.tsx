import { Link, useNavigate } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { useQuery } from "convex/react";
import { Globe2, LoaderCircle, Send } from "lucide-react";
import { useContext, useEffect, useState, type FormEvent } from "react";
import { ProjectTabContext } from "@/components/studio/projects/project-tab";
import { hasLocalChanges } from "@/lib/comic/storage";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogDescription } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { ComicRequestError, publishSavedComic, type OwnedSeries, type SavedProject } from "@/lib/comic/cloud";
import { ComicDialogContent } from "../comic-dialog";
import { ComicLoading } from "../comic-layout";
import { SeriesTagPicker } from "../series/series-tag-picker";
import { ChapterDialogActions, ChapterDialogLayout, chapterDialogSubmit, chapterDialogWidth } from "./chapter-dialog-layout";
import { ScheduledRelease, ReleaseFields } from "./release-calendar";
import { ChapterSeriesPicker } from "./chapter-series-picker";
import { ChapterUpdateDialog } from "./chapter-update-dialog";
import { CorrectionPicker } from "./correction-picker";
import { SynopsisField } from "./synopsis-field";

export function PublishDialog({ project, onClose, studio = false }: {
  project: SavedProject | null | undefined; onClose: () => void; studio?: boolean;
}) {
  if (!project) return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <ComicDialogContent title="Publication">
        {project === undefined ? <ComicLoading label="Chargement du projet…" /> :
          <p role="alert" className="p-6 text-sm text-destructive">Ce projet est introuvable.</p>}
      </ComicDialogContent>
    </Dialog>
  );
  if (project.scheduledAt) return <ScheduledRelease project={project} at={project.scheduledAt} onClose={onClose} />;
  return <CheckedPublication key={project._id} project={project} studio={studio} onClose={onClose} />;
}

function CheckedPublication({ project, studio, onClose }: {
  project: SavedProject; studio: boolean; onClose: () => void;
}) {
  const [check, setCheck] = useState<"pending" | "ready" | "modified" | "unknown">(studio ? "ready" : "pending");
  useEffect(() => {
    if (check !== "pending") return;
    let active = true;
    hasLocalChanges(project).then(
      changed => { if (active) setCheck(changed ? "modified" : "ready"); },
      () => { if (active) setCheck("unknown"); },
    );
    return () => { active = false; };
  }, [check, project]);

  if (check !== "ready") return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <ComicDialogContent title="Vérifier le brouillon">
        {check === "pending" ? <ComicLoading label="Vérification des modifications locales…" /> :
          <div className="grid gap-4 p-5 text-sm">
            <DialogDescription>
              {check === "modified" ? "Cet appareil contient des modifications non synchronisées." : "Impossible de vérifier le brouillon de cet appareil."}
              {" "}Seule la version enregistrée sur le compte sera publiée.
            </DialogDescription>
            <Link to="/atelier" search={{ projet: project._id }} className={buttonVariants()}>Ouvrir dans l’atelier</Link>
            <Button variant="outline" onClick={() => setCheck("ready")}>Continuer avec la version du compte</Button>
          </div>}
      </ComicDialogContent>
    </Dialog>
  );

  if (project.publicationId) return <ChapterUpdateDialog project={project} onClose={onClose} />;
  return <FirstPublication initial={project} onClose={onClose} studio={studio} />;
}

// Le contenu validé reste celui présenté à l’ouverture, même si un autre appareil enregistre.
function FirstPublication({ initial, onClose, studio }: { initial: SavedProject; onClose: () => void; studio: boolean }) {
  const [project] = useState(initial);
  const tab = useContext(ProjectTabContext);
  const [correcting, setCorrecting] = useState(false);
  const navigate = useNavigate();
  const webtoon = project.webtoon;
  const target = project.targetSeries;
  const suggested = useQuery(api.comicSeries.getMine, target ? { seriesId: target } : "skip");
  const [choice, setChoice] = useState<OwnedSeries | null>();
  const series = choice === undefined && suggested && suggested.webtoon === webtoon ? suggested : choice ?? undefined;
  const [enteredSeriesTitle, setSeriesTitle] = useState<string>();
  const [season, setSeason] = useState("");
  const [date, setDate] = useState<string>();
  const [tags, setTags] = useState<SeriesTag[]>([]);
  const [description, setDescription] = useState("");
  const [preparing, setPreparing] = useState<number>();
  const [error, setError] = useState<string>();
  const busy = preparing !== undefined;
  const seriesTitle = enteredSeriesTitle ?? project.title;
  const canPublish = !busy && (!target || suggested !== undefined) && (!!series || !!seriesTitle.trim());

  if (correcting && series && tab) return (
    <CorrectionPicker series={series} onBack={() => setCorrecting(false)} onSelect={targetId => {
      tab.setCorrection({ source: project, targetId });
      onClose();
      tab.openProject({ projet: targetId });
    }} />
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canPublish) return;
    setPreparing(0);
    setError(undefined);
    try {
      const options = series ? { description, seriesId: series._id } : { description, seriesTitle, tags };
      const publishAt = date === undefined ? undefined : new Date(date).getTime();
      if (publishAt !== undefined && !(publishAt > Date.now())) {
        setError("Choisissez une date et une heure futures.");
        return;
      }
      const result = await publishSavedComic(project, {
        ...options, publishAt, season: season ? Number(season) : undefined,
      }, setPreparing);
      if ("scheduledAt" in result) {
        toast.success("Chapitre programmé.");
        onClose();
        return;
      }
      const { publicationId } = result;
      toast.success("Chapitre publié.");
      if (studio) return onClose();
      await navigate({ to: "/publications/$publicationId", params: { publicationId } });
    } catch (failure) {
      setError(failure instanceof ComicRequestError ? failure.message : "La publication a échoué. Vérifiez que toutes les images du projet s’affichent, puis réessayez.");
    } finally {
      setPreparing(undefined);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <ComicDialogContent title="Publier un chapitre" className={chapterDialogWidth} busy={busy}>
          <form onSubmit={submit}>
            <ChapterDialogLayout project={project} busy={busy}>
              <ChapterSeriesPicker
                webtoon={webtoon} series={series} onSelect={(value) => { setChoice(value ?? null); setDate(undefined); }} title={seriesTitle} onTitleChange={setSeriesTitle} disabled={busy}
              />
              {series && series.chapterCount > 0 && (tab
                ? <Button type="button" disabled={busy} variant="outline" className="h-auto rounded-md py-2 whitespace-normal"
                    onClick={() => setCorrecting(true)}>Corriger un chapitre existant</Button>
                : <Link to="/atelier" search={{ projet: project._id }} className="text-sm font-semibold underline underline-offset-2">
                    Pour corriger un chapitre existant, ouvrez ce projet dans l’atelier.
                  </Link>)}
              <SynopsisField value={description} onChange={setDescription} disabled={busy} />
              {webtoon && <ReleaseFields busy={busy} existing={!!series} season={season} setSeason={setSeason} date={date} setDate={setDate} />}
              {!series && <SeriesTagPicker value={tags} onChange={setTags} disabled={busy} />}
              <DialogDescription className="flex gap-2 text-[13px] leading-5">
                <Globe2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                La version enregistrée de {webtoon ? "votre chapitre" : "vos planches"} sera visible dans le catalogue public.
              </DialogDescription>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              {preparing !== undefined && (
                <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                  <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin" />
                  {preparing < project.pageCount ? `Préparation des ${webtoon ? "séquences" : "planches"} (${preparing}/${project.pageCount})…` : "Envoi de la publication…"}
                </p>
              )}
              <ChapterDialogActions busy={busy}>
                <Button type="submit" className={chapterDialogSubmit} disabled={!canPublish}>
                  <Send className="size-4" aria-hidden="true" /> {date === undefined ? "Publier" : "Programmer"} le chapitre
                </Button>
              </ChapterDialogActions>
            </ChapterDialogLayout>
          </form>
      </ComicDialogContent>
    </Dialog>
  );
}
