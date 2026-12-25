import { Link } from "@tanstack/react-router";
import { CheckCircle2, ChevronDown, CircleAlert, Clock3, ListOrdered, LoaderCircle, RotateCw, X } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { blocked, inProgress, sameSeries, waitingForCreation, type PublicationJob } from "@/lib/comic/publication-queue";
import { attachSiteScrollbars } from "@/lib/site-scrollbars";
import { cn } from "@/lib/utils";
import { ProjectCover } from "../creations/project-cover";
import { PublicationProgressBar } from "./publication-progress";

type Props = { jobs: readonly PublicationJob[]; remove: (id: number) => void; retry: (id: number) => void };

const action = "text-xs font-bold text-primary underline-offset-4 hover:underline";

export function PublicationDock({ jobs, remove, retry }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const panel = useId();
  const active = jobs.filter(job => inProgress(job) && job.state.phase !== "queued");
  const queued = jobs.filter(job => job.state.phase === "queued");
  const paused = queued.filter(job => blocked(job, jobs)).length;
  const errors = jobs.filter(job => job.state.phase === "failed");
  const completed = jobs.filter(job => job.state.phase === "done");
  const summary = [
    active.length && "1 en cours",
    queued.length > paused && `${queued.length - paused} en attente`,
    paused && `${paused} en pause`,
    errors.length && `${errors.length} en échec`,
    completed.length && `${completed.length} terminée${completed.length > 1 ? "s" : ""}`,
  ].filter(Boolean).join(" · ");
  return (
    <aside aria-label="Suivi des publications" className={cn(
      "fixed right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 w-[min(23rem,calc(100vw-1.5rem))]",
      "overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl sm:right-6 sm:bottom-6",
      collapsed && "w-fit max-w-[calc(100vw-1.5rem)]",
      "[body:has([data-publication-dialog])_&]:hidden",
    )}>
      <button type="button" aria-controls={panel} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}
        className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-3 text-left hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
          <ListOrdered className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">Publications</span>
          <span aria-live="polite" className={cn("block text-xs text-muted-foreground", errors.length > 0 && "text-destructive")}>{summary}</span>
        </span>
        <ChevronDown className={cn("size-4", collapsed && "rotate-180")} aria-hidden="true" />
      </button>
      <div id={panel} hidden={collapsed}>
        <ol ref={attachSiteScrollbars} className="max-h-[48dvh] divide-y overflow-y-auto overscroll-contain border-t">
          {[...active, ...errors, ...queued, ...completed.reverse()].map(job => (
            <PublicationRow key={job.id} job={job} jobs={jobs} remove={remove} retry={retry} />
          ))}
        </ol>
        {(active.length > 0 || queued.length > 0) && <p className="border-t bg-muted/50 px-4 py-2 text-xs text-muted-foreground">
          Gardez cet onglet ouvert jusqu’à la fin des envois.
        </p>}
      </div>
    </aside>
  );
}

function PublicationRow({ job, jobs, remove, retry }: Props & { job: PublicationJob }) {
  const { state, project, options, series, id } = job;
  const title = options.chapterTitle;
  const seriesName = series?.title ?? options.seriesTitle ?? project.title;
  const waiting = state.phase === "queued";
  const finished = state.phase === "done";
  const failed = state.phase === "failed";
  const removable = waiting || finished || failed;
  const following = failed && jobs.some(next => next.id > id && inProgress(next) && sameSeries(job, next));
  const dependents = waitingForCreation(job, jobs).length;
  const Icon = failed ? CircleAlert : finished ? CheckCircle2 : waiting ? Clock3 : LoaderCircle;
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <ProjectCover project={project} portrait className="w-10 shrink-0 rounded-md" />
      <div className="grid min-w-0 flex-1 gap-2">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {seriesName !== title && <div className="truncate text-xs text-muted-foreground" title={seriesName}>{seriesName}</div>}
            <h3 className="line-clamp-2 text-sm font-bold wrap-anywhere" title={title}>{title}</h3>
          </div>
          <Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground",
            !removable && "text-primary motion-safe:animate-spin", failed && "text-destructive", finished && "text-emerald-600 dark:text-emerald-400")} />
          {removable && !following && !dependents && <Button type="button" variant="ghost" size="icon-xs" className="-mt-0.5 rounded"
            aria-label={`${waiting ? "Retirer de la file" : "Fermer"} · ${title}`} onClick={() => remove(id)}><X /></Button>}
        </div>
        {finished ? (
          <div role="status" className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium">
            {"publicationId" in state.result ? <>
              {project.publicationId ? "Modifications publiées" : "Chapitre publié"}
              <Link className={action} to="/publications/$publicationId" params={{ publicationId: state.result.publicationId }}
                onClick={() => remove(id)}>Voir le chapitre</Link>
            </> : <>
              Chapitre programmé
              <Link className={action} to="/mes-creations" search={{ publier: project._id }} onClick={() => remove(id)}>Programmation</Link>
            </>}
          </div>
        ) : failed ? (
          <>
            <p role="alert" className="text-xs text-destructive">{state.message}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Button size="sm" variant="outline" className="rounded-md" onClick={() => retry(id)}><RotateCw /> Réessayer</Button>
              <Link className={action} to="/mes-creations" search={{ publier: project._id }}>Modifier</Link>
              {following && !dependents && <button type="button" className={action} onClick={() => remove(id)}>Retirer et continuer</button>}
            </div>
          </>
        ) : <PublicationProgressBar job={job} jobs={jobs} />}
        {removable && dependents > 0 && (
          <button type="button" className={cn(action, "justify-self-start")} onClick={() => remove(id)}>
            Retirer les {dependents + 1} envois de cette série
          </button>
        )}
      </div>
    </li>
  );
}
