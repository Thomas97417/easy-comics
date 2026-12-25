import type { ReactNode } from "react";
import { blocked, inProgress, type PublicationJob } from "@/lib/comic/publication-queue";

type Props = { job: PublicationJob; jobs: readonly PublicationJob[] };

function phaseLabel({ job, jobs }: Props) {
  switch (job.state.phase) {
    case "queued": {
      if (blocked(job, jobs)) return "En pause · chapitre précédent en échec";
      const position = jobs.filter(item => inProgress(item) &&
        (item.state.phase !== "queued" || (item.id < job.id && !blocked(item, jobs)))).length + 1;
      return `En attente · position ${position}`;
    }
    case "preparing": return job.project.webtoon ? "Préparation des séquences" : "Préparation des planches";
    case "cover": return "Préparation de la couverture…";
    case "checking": return "Vérification des fichiers";
    case "reserving": return "Préparation de l’envoi…";
    case "uploading": return "Envoi des fichiers";
    case "waiting": return "En attente du serveur · reprise automatique";
    case "finalizing": return job.options.publishAt ? "Programmation en cours…" : "Finalisation de la publication…";
    case "done": return "scheduledAt" in job.state.result ? "Chapitre programmé" : "Chapitre publié";
    case "failed": return "Échec de la publication";
  }
}

export function PublicationProgressBar({ job, jobs }: Props) {
  const label = phaseLabel({ job, jobs });
  const progress = "completed" in job.state ? job.state : undefined;
  return (
    <div className="grid min-w-0 gap-2">
      <div role="status" className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span>{label}</span>
        {progress && <span className="shrink-0 font-semibold text-foreground tabular-nums">{progress.completed}/{progress.total}</span>}
      </div>
      {job.state.phase === "queued" ? null : progress ? (
        <progress aria-label={label} value={progress.completed} max={progress.total}
          className="block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-muted accent-brand [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-brand" />
      ) : (
        <div role="progressbar" aria-label={label} className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-brand/60 motion-safe:animate-pulse" />
        </div>
      )}
    </div>
  );
}

// Les deux états occupent la même case. L’avertissement conserve la hauteur du formulaire.
export function PublicationNotice({ job, jobs, children }: Omit<Props, "job"> & { job?: PublicationJob; children: ReactNode }) {
  const pending = job && inProgress(job);
  return (
    <div className="grid min-h-10 items-center [&>*]:col-start-1 [&>*]:row-start-1">
      <div className={pending ? "invisible" : undefined}>{children}</div>
      {pending && <PublicationProgressBar job={job} jobs={jobs} />}
    </div>
  );
}
