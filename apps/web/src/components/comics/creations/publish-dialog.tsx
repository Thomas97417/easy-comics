import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { useQuery } from "convex/react";
import { Globe2 } from "lucide-react";
import { useContext, useEffect, useState, type FormEvent } from "react";
import { ProjectTabContext } from "@/components/studio/projects/project-tab";
import { hasLocalChanges } from "@/lib/comic/storage";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogDescription } from "@/components/ui/dialog";
import type { SavedProject } from "@/lib/comic/cloud";
import { waitingForCreation, type PublicationSeries } from "@/lib/comic/publication-queue";
import { releaseTime, releaseTimestamp } from "@/lib/comic/release-time";
import { ComicDialogContent } from "../comic-dialog";
import { ComicLoading } from "../comic-layout";
import { PublicationNotice } from "../publication/publication-progress";
import { useChapterPublication } from "../publication/publication-session";
import { SeriesTagPicker } from "../series/series-tag-picker";
import { ChapterDialogActions, ChapterDialogLayout, ChapterPublishButton, chapterDialogClass } from "./chapter-dialog-layout";
import { ScheduledRelease, ReleaseFields } from "./release-calendar";
import { ChapterSeriesPicker } from "./chapter-series-picker";
import { ChapterUpdateDialog } from "./chapter-update-dialog";
import { CorrectionPicker } from "./correction-picker";
import { SynopsisField } from "./synopsis-field";
import { TitleField } from "./title-field";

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
  return <CheckedPublication key={project._id} project={project} studio={studio} onClose={onClose} />;
}

function CheckedPublication({ project: initial, studio, onClose }: {
  project: SavedProject; studio: boolean; onClose: () => void;
}) {
  // Conserver la version présentée à l’ouverture, même si le projet change pendant l’envoi.
  const [project] = useState(initial);
  const [check, setCheck] = useState<"pending" | "ready" | "modified" | "unknown">(studio || project.scheduledAt ? "ready" : "pending");
  useEffect(() => {
    if (check !== "pending") return;
    let active = true;
    hasLocalChanges(project).then(
      changed => { if (active) setCheck(changed ? "modified" : "ready"); },
      () => { if (active) setCheck("unknown"); },
    );
    return () => { active = false; };
  }, [check, project]);

  if (project.scheduledAt) return <ScheduledRelease project={project} at={project.scheduledAt} onClose={onClose} />;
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
  return <FirstPublication project={project} onClose={onClose} />;
}

function FirstPublication({ project, onClose }: { project: SavedProject; onClose: () => void }) {
  const { job, jobs, busy, failure, submit } = useChapterPublication(project, onClose);
  const options = job?.options;
  const tab = useContext(ProjectTabContext);
  const [correcting, setCorrecting] = useState(false);
  const webtoon = project.webtoon;
  const target = project.targetSeries;
  const suggested = useQuery(api.comicSeries.getMine, target ? { seriesId: target } : "skip");
  const [choice, setChoice] = useState<PublicationSeries | null | undefined>(job ? job.series ?? null : undefined);
  const series = choice === undefined && suggested && suggested.webtoon === webtoon ? suggested : choice ?? undefined;
  const [enteredSeriesTitle, setSeriesTitle] = useState(options?.seriesTitle);
  const [chapterTitle, setChapterTitle] = useState(options?.chapterTitle ?? project.title);
  const [season, setSeason] = useState(options?.season?.toString() ?? "");
  const [time, setTime] = useState(() => releaseTime(options?.publishAt));
  const [tags, setTags] = useState<SeriesTag[]>(options?.tags ?? []);
  const [description, setDescription] = useState(options?.description ?? "");
  const [error, setError] = useState<string>();
  const seriesTitle = enteredSeriesTitle ?? project.title;
  const publishAt = releaseTimestamp(time);
  const invalidTime = !busy && publishAt !== undefined && !(publishAt > Date.now());
  const canPublish = !busy && !invalidTime && (!time || publishAt !== undefined)
    && !!chapterTitle.trim() && (!target || suggested !== undefined) && (!!series || !!seriesTitle.trim());

  if (correcting && series?._id && tab) return (
    <CorrectionPicker series={series} onBack={() => setCorrecting(false)} onSelect={targetId => {
      tab.setCorrection({ source: project, targetId });
      onClose();
      tab.openProject({ projet: targetId });
    }} />
  );

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canPublish) return;
    if (job && waitingForCreation(job, jobs).length && (series || seriesTitle.trim() !== job.options.seriesTitle)) {
      setError("Des chapitres attendent la création de cette série. Retirez-les de la file avant de changer de série.");
      return;
    }
    if (publishAt !== undefined && !(publishAt > Date.now())) {
      setError("Choisissez une date et une heure futures.");
      return;
    }
    setError(submit({
      ...(series ? { seriesId: series._id } : { seriesTitle: seriesTitle.trim(), tags }),
      chapterTitle: chapterTitle.trim(), description, publishAt, season: season ? Number(season) : undefined,
    }, series));
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <ComicDialogContent title="Publier un chapitre" className={chapterDialogClass} busy={busy}>
        <form className="grid min-h-0" onSubmit={confirm}>
          <ChapterDialogLayout project={project} busy={busy}>
            <ChapterSeriesPicker
              jobs={jobs.filter(other => !job || other.id < job.id)}
              webtoon={webtoon} series={series} onSelect={value => { setChoice(value ?? null); setTime(undefined); setError(undefined); }}
              title={seriesTitle} onTitleChange={setSeriesTitle} disabled={busy}
            />
            {series?._id && series.chapterCount > 0 && (tab
              ? <Button type="button" disabled={busy} variant="outline" className="h-auto rounded-md py-2 whitespace-normal"
                  onClick={() => setCorrecting(true)}>Corriger un chapitre existant</Button>
              : <Link to="/atelier" search={{ projet: project._id }} className="text-sm font-semibold underline underline-offset-2">
                  Pour corriger un chapitre existant, ouvrez ce projet dans l’atelier.
                </Link>)}
            <TitleField label="Titre du chapitre" value={chapterTitle} onChange={setChapterTitle} disabled={busy} />
            <SynopsisField value={description} onChange={setDescription} disabled={busy} />
            {webtoon && <ReleaseFields busy={busy} existing={!!series} season={season} setSeason={setSeason}
              time={time} setTime={value => { setTime(value); setError(undefined); }} />}
            {invalidTime && <p role="alert" className="text-sm text-destructive">
              {Number.isNaN(publishAt) ? "Cette heure n’existe pas ce jour-là. Choisissez une autre heure." : "Choisissez une date et une heure futures."}
            </p>}
            {!series && <SeriesTagPicker value={tags} onChange={setTags} disabled={busy} />}
            <PublicationNotice job={job} jobs={jobs}>
              <DialogDescription className="flex gap-2 text-[13px] leading-5">
                <Globe2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {time ? "La version actuelle sera publiée à la date choisie. Les modifications ultérieures resteront privées."
                  : `La version enregistrée de ${webtoon ? "votre chapitre" : "vos planches"} sera visible dans le catalogue public.`}
              </DialogDescription>
            </PublicationNotice>
            {!invalidTime && (error || failure) && <p role="alert" className="text-sm text-destructive">{error || failure}</p>}
            <ChapterDialogActions busy={busy} minimize={busy}>
              <ChapterPublishButton busy={busy} disabled={!canPublish}
                label={time ? "Programmer le chapitre" : "Publier le chapitre"} />
            </ChapterDialogActions>
          </ChapterDialogLayout>
        </form>
      </ComicDialogContent>
    </Dialog>
  );
}
