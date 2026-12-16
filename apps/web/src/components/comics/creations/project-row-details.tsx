import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { BookOpen, CalendarDays, Clock3, Files, Globe, History, Layers3, LockKeyhole } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import { comicSequences, comicPages, comicTime, formatComicDate } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { PublicationStats } from "../comic-stats";
import { ProjectActions } from "./project-actions";

export type ListedProject = FunctionReturnType<typeof api.comicProjects.listMine>["page"][number];

function ProjectInfo({ project }: { project: ListedProject }) {
  const { title, publication, updatedAt, createdAt, pageCount, revision } = project;
  const published = project.publicationId && !project.publicationIsPrivate;
  const Icon = published ? Globe : LockKeyhole;
  const series = publication?.seriesTitle !== title ? publication?.seriesTitle : undefined;
  return (
    <div className="grid min-w-0 grid-cols-1 items-center gap-2 @min-[32rem]/projects:grid-cols-[minmax(0,1fr)_auto] @min-[32rem]/projects:gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] leading-4 font-semibold @min-[32rem]/projects:text-xs",
          published ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground",
        )}>
          <Icon aria-hidden="true" className="size-3.5" />{published ? "Publié" : "Privé"}
        </span>
        {publication?.genre && <span className="truncate text-xs font-medium text-muted-foreground">{publication.genre}</span>}
      </div>
      <h3 className="comic-type col-span-full line-clamp-2 text-[clamp(1.25rem,4.2cqw,2rem)] wrap-anywhere group-hover:text-primary">{title}</h3>
      <div className="col-span-full flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground @min-[38rem]/projects:text-[13px]">
        <span className="inline-flex items-center gap-1.5"><Files aria-hidden="true" className="size-3.5" /><CompactCount count={pageCount} format={project.webtoon ? comicSequences : comicPages} /></span>
        <span className="inline-flex items-center gap-1.5"><History aria-hidden="true" className="size-3.5" />Version {revision}</span>
        {publication && (series || publication.chapter !== undefined) && (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Layers3 aria-hidden="true" className="size-3.5 shrink-0" />
            {series && <span className="truncate">{series}</span>}
            {publication.chapter !== undefined && <span className="shrink-0">{series && "· "}{project.webtoon ? "Épisode" : "Chapitre"} {publication.chapter}</span>}
          </span>
        )}
        {!publication && createdAt !== undefined && (
          <time className="hidden items-center gap-1.5 @min-[32rem]/projects:inline-flex" dateTime={new Date(createdAt).toISOString()}>
            <CalendarDays aria-hidden="true" className="size-3.5" />Créé le {formatComicDate(createdAt, true)}
          </time>
        )}
      </div>
      <time
        className="flex items-center gap-1.5 text-xs text-muted-foreground @min-[32rem]/projects:col-start-2 @min-[32rem]/projects:row-start-1"
        dateTime={new Date(updatedAt).toISOString()}
      >
        <Clock3 aria-hidden="true" className="size-3.5 shrink-0" />
        <span>Modifié le {formatComicDate(updatedAt, true)}<span className="hidden @min-[40rem]/projects:inline"> à {comicTime.format(updatedAt)}</span></span>
      </time>
    </div>
  );
}

export function ProjectRowDetails({ project }: { project: ListedProject }) {
  const { publication } = project;
  const stats = publication?.readingStats;
  return (
    <div className="contents min-w-0 flex-col self-stretch @min-[32rem]/projects:flex">
      <div className="contents pb-4 @min-[32rem]/projects:block">
        <ProjectInfo project={project} />
        {stats && (
          <p className="col-span-full mt-2 text-xs text-muted-foreground">
            Lectures connectées · {stats.started} au départ · {stats.halfway} à mi-parcours · {stats.finished} à la fin
          </p>
        )}
        {publication?.description.trim() && (
          <p className="col-span-full line-clamp-2 text-sm leading-5 wrap-anywhere text-muted-foreground @min-[32rem]/projects:mt-2">{publication.description}</p>
        )}
      </div>
      <div className="col-span-full mt-auto flex flex-wrap items-center gap-2 border-t pt-3">
        <span className={cn(
          "inline-flex items-center gap-2 text-[13px] font-semibold group-hover:text-primary",
          publication && "mr-3 hidden border-r pr-5 @min-[43rem]/projects:inline-flex",
        )}>
          <BookOpen aria-hidden="true" className="size-4" />
          {project.publicationId && !project.publicationIsPrivate ? "Lire" : "Aperçu"}
        </span>
        {publication && (
          <PublicationStats
            publication={publication}
            className="gap-x-2 @min-[19rem]/projects:gap-x-3 @min-[38rem]/projects:gap-x-5 @min-[38rem]/projects:text-sm"
          />
        )}
        <ProjectActions project={project} list />
      </div>
    </div>
  );
}
