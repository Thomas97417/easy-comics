import { Link } from "@tanstack/react-router";
import { CalendarClock, ChevronRight, EyeOff, Globe, PencilLine } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { SavedProject } from "@/lib/comic/cloud";
import { releaseDate } from "@/lib/comic/creations";
import { comicPages, formatComicDate, sequenceCount } from "@/lib/comic/format";
import { unpublished } from "@/lib/comic/versions";
import { cn } from "@/lib/utils";
import type { CollectionLayout } from "../layout-toggle";
import { PortraitCover } from "../publication-portrait";
import { StoredProjectCard } from "./project-organization";
import { ProjectActions } from "./project-actions";
import { ProjectCover } from "./project-cover";

function ProjectStatus({ project, list }: { project: SavedProject; list: boolean }) {
  const { scheduledAt, publicationId, publicationIsPrivate } = project;
  const online = publicationId && !publicationIsPrivate;
  const Icon = scheduledAt ? CalendarClock : !publicationId ? PencilLine : online ? Globe : EyeOff;
  const label = scheduledAt ? "Programmé" : !publicationId ? "Brouillon" : online ? "En ligne" : "Hors ligne";
  const changed = scheduledAt ? project.revision !== project.scheduledRevision : unpublished(project);
  return (
    <div className={cn("grid min-w-0 justify-items-start gap-0.5 text-xs font-medium text-muted-foreground",
      list && "@max-[39rem]/projects:ml-[50px]")}>
      <span className={cn(
        "inline-flex items-center gap-1.5 font-semibold",
        online && "text-emerald-700 dark:text-emerald-400",
        scheduledAt && "text-violet-700 dark:text-violet-300",
      )}>
        <Icon aria-hidden="true" className="size-3.5" /> {label}
      </span>
      {scheduledAt && <time dateTime={new Date(scheduledAt).toISOString()}>{releaseDate(scheduledAt)}</time>}
      {changed && <span className="font-semibold text-accent-foreground">
        {scheduledAt ? "Brouillon modifié" : project.publishedRevision === undefined ? "Brouillon à vérifier" : "Modifications non publiées"}
      </span>}
    </div>
  );
}

export function ProjectCard({ project, layout }: { project: SavedProject; layout: CollectionLayout }) {
  if (project.folder) return <StoredProjectCard project={project} />;
  const { title, chapter, pageCount, webtoon, updatedAt } = project;
  const list = layout === "list";
  const coverClass = list
    ? "h-12 w-[39px] shrink-0 rounded-md @min-[39rem]/projects:h-[54px] @min-[39rem]/projects:w-11"
    : "aspect-5/4 w-full rounded-lg @max-[24rem]/projects:aspect-square";
  const label = chapter ? `Chapitre ${chapter} · ${title}` : title;
  return (
    <li className={cn("group relative isolate min-w-0", list
      ? "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 gap-y-1 py-[11px] @min-[39rem]/projects:grid-cols-[minmax(0,1.35fr)_minmax(11rem,1fr)_auto] @min-[39rem]/projects:gap-3 @min-[44rem]/projects:pl-8"
      : "flex flex-col gap-2.5")}>
      {/* Un seul lien étendu à la ligne, sauf le menu d’options. */}
      <Link to="/atelier" search={{ projet: project._id }} aria-label={`Ouvrir ${label} dans l’atelier`}
        className={cn("peer flex min-w-0 gap-[11px] outline-none after:absolute after:inset-0 after:z-10 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring",
          list ? "items-center @min-[39rem]/projects:gap-3.5" : "flex-col")}>
        {!project.hasThumbnail && !unpublished(project) && project.live?.cover
          ? <PortraitCover cover={project.live.cover} className={coverClass} />
          : <ProjectCover project={project} portrait className={coverClass} />}
        <div className="min-w-0">
          <div className="mb-1 text-xs font-medium text-muted-foreground">
            {!!chapter && <><strong className="text-foreground">Chapitre {chapter}</strong> · </>}
            {webtoon ? sequenceCount(pageCount) : comicPages(pageCount)}
            {!chapter && <> · <time dateTime={new Date(updatedAt).toISOString()}>
              <span className="sr-only">Modifié le </span>{formatComicDate(updatedAt, true)}
            </time></>}
          </div>
          <h3 className="text-sm leading-snug font-bold tracking-tight wrap-anywhere group-has-[a:hover]:text-primary @min-[39rem]/projects:text-[15px]">
            {title}
          </h3>
        </div>
        {list && <ChevronRight className="ml-auto size-4 shrink-0 text-muted-foreground @min-[30rem]/projects:hidden" aria-hidden="true" />}
      </Link>
      <ProjectStatus project={project} list={list} />
      <div className={cn("flex items-center peer-hover:[&>span]:bg-muted", list
        ? "col-start-2 row-span-2 row-start-1 gap-1.5 @min-[39rem]/projects:col-start-3 @min-[39rem]/projects:row-span-1"
        : "mt-auto gap-1")}>
        <span aria-hidden="true" className={cn(buttonVariants({ variant: "outline" }),
          "min-h-9 rounded-lg border-input font-semibold pointer-coarse:min-h-11",
          list ? "@max-[30rem]/projects:hidden" : "h-auto min-w-0 flex-1 px-1 py-1 text-center whitespace-normal")}>
          <span>Ouvrir<span className="@max-[39rem]/projects:hidden"> l’atelier</span></span>
        </span>
        <div className="relative z-20">
          <ProjectActions project={project} label={label} />
        </div>
      </div>
    </li>
  );
}
