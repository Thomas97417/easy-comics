import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { BookOpen, CalendarDays, Clock3, Eye, Files, Globe, Heart, History, Layers3, LockKeyhole, MessageCircle } from "lucide-react";
import { comicNumber, comicPages, comicTime, formatComicDate, formatComicViews } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ProjectActions } from "./project-actions";

export type ListedProject = FunctionReturnType<typeof api.comicProjects.listMine>["page"][number];

function ProjectStats({ publication }: { publication: NonNullable<ListedProject["publication"]> }) {
  const { viewCount, likeCount, commentCount } = publication;
  const stats = [
    { icon: Eye, count: viewCount, label: formatComicViews(viewCount) },
    { icon: Heart, count: likeCount, label: `${comicNumber.format(likeCount)} mention${likeCount > 1 ? "s" : ""} J’aime` },
    { icon: MessageCircle, count: commentCount, label: `${comicNumber.format(commentCount)} commentaire${commentCount > 1 ? "s" : ""}` },
  ];
  return (
    <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs font-medium tabular-nums @min-[19rem]/projects:gap-x-3 @min-[38rem]/projects:gap-x-5 @min-[38rem]/projects:text-sm">
      {stats.map(({ icon: Icon, count, label }) => (
        <span key={label} title={label} className="inline-flex items-center gap-1.5">
          <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
          <span aria-hidden="true">{comicNumber.format(count)}</span>
          <span className="sr-only">{label}</span>
        </span>
      ))}
    </div>
  );
}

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
        <span className="inline-flex items-center gap-1.5"><Files aria-hidden="true" className="size-3.5" />{comicPages(pageCount)}</span>
        <span className="inline-flex items-center gap-1.5"><History aria-hidden="true" className="size-3.5" />Version {revision}</span>
        {publication && (series || publication.chapter !== undefined) && (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Layers3 aria-hidden="true" className="size-3.5 shrink-0" />
            {series && <span className="truncate">{series}</span>}
            {publication.chapter !== undefined && <span className="shrink-0">{series && "· "}Chapitre {publication.chapter}</span>}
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
  return (
    <div className="contents min-w-0 flex-col self-stretch @min-[32rem]/projects:flex">
      <div className="contents pb-4 @min-[32rem]/projects:block">
        <ProjectInfo project={project} />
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
        {publication && <ProjectStats publication={publication} />}
        <ProjectActions project={project} list />
      </div>
    </div>
  );
}
