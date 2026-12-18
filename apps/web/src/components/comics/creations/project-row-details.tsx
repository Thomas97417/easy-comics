import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import type { FunctionReturnType } from "convex/server";
import { BookOpen, CloudCheck, Eye, Globe, LockKeyhole } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { comicSequences, comicPages, comicTime, formatComicDate } from "@/lib/comic/format";
import { publicationStatus, unpublished } from "@/lib/comic/versions";
import { cn } from "@/lib/utils";
import { PublicationStats } from "../comic-stats";
import { PortraitCover } from "../publication-portrait";
import { ProjectActions } from "./project-actions";
import { ProjectCover } from "./project-cover";
import { ProjectPreviewDialog } from "./project-preview-dialog";

export type ListedProject = FunctionReturnType<typeof api.comicProjects.listMine>["page"][number];

const row = "flex flex-wrap items-center gap-2 border-t sm:gap-3 py-3.5";
const label = "flex items-center gap-1.5 text-xs font-semibold";
const title = "my-0.5 text-base font-bold wrap-anywhere";
const cover = "w-12 shrink-0 rounded-md @min-[25rem]/projects:w-14";

export function ProjectRowDetails({ project }: { project: ListedProject }) {
  const { publication: live, updatedAt, publicationId, publicationIsPrivate: offline } = project;
  const changed = unpublished(project);
  const stats = live?.readingStats;
  const Icon = offline ? LockKeyhole : Globe;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="min-w-0">
          {live?.seriesTitle && <p className="truncate text-xs font-semibold text-muted-foreground">{live.seriesTitle}</p>}
          <h3 className="comic-type text-xl wrap-anywhere sm:text-2xl">{live?.chapter ? `Chapitre ${live.chapter}` : project.title}</h3>
        </div>
        <span className="rounded-md bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">
          {changed ? (project.publishedRevision ? "Modifications non publiées" : "Brouillon à vérifier") : publicationStatus(project)}
        </span>
      </div>
      {live && publicationId && <div className={row}>
        {live.cover && <PortraitCover cover={live.cover} className={cover} />}
        <div className="min-w-0 flex-1 basis-28 sm:basis-36">
          <span className={cn(label, offline ? "text-muted-foreground" : "text-emerald-700 dark:text-emerald-400")}>
            <Icon className="size-3.5" /> {offline ? "Hors ligne" : "En ligne"} · v{project.publicationVersion}
          </span>
          <p className={title}>{live.title}</p>
          {live.description && <p className="mb-1 line-clamp-2 text-sm wrap-anywhere text-muted-foreground">{live.description}</p>}
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {project.webtoon ? "Webtoon" : comicPages(live.pageCount)}
            <PublicationStats publication={live} />
          </div>
          {stats && <p className="mt-1 text-xs text-muted-foreground">Lectures connectées · {stats.started} au départ · {stats.halfway} à mi-parcours · {stats.finished} à la fin</p>}
        </div>
        {!offline && <Link to="/publications/$publicationId" params={{ publicationId }}
          className={cn(buttonVariants({ variant: "outline" }), "rounded-md")}><BookOpen /> Lire en ligne</Link>}
      </div>}
      {(!live || changed) && <div className={row}>
        <ProjectCover project={project} portrait className={cover} />
        <div className="min-w-0 flex-1 basis-28 sm:basis-36">
          <span className={cn(label, "text-muted-foreground")}><CloudCheck className="size-3.5" /> Brouillon enregistré</span>
          {live && <p className={title}>{project.title}</p>}
          <time className="text-xs text-muted-foreground" dateTime={new Date(updatedAt).toISOString()}>
            {project.webtoon ? comicSequences(project.pageCount) : comicPages(project.pageCount)} · {formatComicDate(updatedAt, true)} à {comicTime.format(updatedAt)}
          </time>
        </div>
        <Dialog>
          <DialogTrigger render={<Button variant="outline" className="rounded-md" />}><Eye /> Aperçu</DialogTrigger>
          <ProjectPreviewDialog project={project} />
        </Dialog>
      </div>}
      <div className="border-t pt-3"><ProjectActions project={project} list /></div>
    </>
  );
}
