import { Link } from "@tanstack/react-router";
import { Clock3, Files } from "lucide-react";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import type { SavedProject } from "@/lib/comic/cloud";
import { comicSequences, comicPages, comicStatsTitle, formatComicDate } from "@/lib/comic/format";
import { compactNumber } from "@/lib/format-count";
import { cn } from "@/lib/utils";
import type { CollectionLayout } from "../layout-toggle";
import { PortraitCaption } from "../publication-portrait";
import { ProjectActions } from "./project-actions";
import { ProjectCover } from "./project-cover";
import { ProjectPreviewDialog } from "./project-preview-dialog";
import { ProjectRowDetails, type ListedProject } from "./project-row-details";

type Props = { project: ListedProject; layout: CollectionLayout };

const cardReader = "absolute inset-0 z-10 cursor-pointer rounded-xl focus-visible:outline-offset-4";

function ProjectReadAction({ project }: { project: SavedProject }) {
  const { title, publicationId } = project;
  const label = `Lire ${title}`;

  if (publicationId && !project.publicationIsPrivate) {
    return <Link to="/publications/$publicationId" params={{ publicationId }} aria-label={label} className={cardReader} />;
  }

  return (
    <Dialog>
      <DialogTrigger aria-label={label} className={cardReader} />
      <ProjectPreviewDialog project={project} />
    </Dialog>
  );
}

function ProjectGridDetails({ project }: { project: SavedProject }) {
  const { title, pageCount, updatedAt } = project;
  const pages = project.webtoon ? comicSequences(pageCount) : comicPages(pageCount);
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <PortraitCaption title={title} list={false}>
        <span className="inline-flex items-center gap-1" title={pages}>
          <Files aria-hidden="true" className="size-3.5" />
          <span aria-hidden="true" className="@min-[13rem]:hidden">{project.webtoon ? "Webtoon" : compactNumber.format(pageCount)}</span>
          <span aria-hidden="true" className="hidden @min-[13rem]:inline">{project.webtoon ? "Webtoon" : comicPages(pageCount, compactNumber)}</span>
          <span className="sr-only">{pages}</span>
        </span>
        <time className="inline-flex items-center gap-1" dateTime={new Date(updatedAt).toISOString()}>
          <Clock3 aria-hidden="true" className="size-3.5" />
          <span><span className="sr-only">Modifié le </span>{formatComicDate(updatedAt, true)}</span>
        </time>
      </PortraitCaption>
      <ProjectActions project={project} list={false} />
    </div>
  );
}

const rowStyle = cn(
  "grid grid-cols-[clamp(5rem,27cqw,7.5rem)_minmax(0,1fr)] items-center gap-3 rounded-xl border bg-card p-3",
  "hover:border-primary/40 focus-within:border-ring motion-safe:transition-colors",
  "@min-[32rem]/projects:grid-cols-[clamp(7.5rem,16cqw,8.5rem)_minmax(0,1fr)] @min-[32rem]/projects:gap-5 @min-[32rem]/projects:p-4",
  "@min-[44rem]/projects:gap-6 @min-[44rem]/projects:pr-6",
);

export function ProjectCard({ project, layout }: Props) {
  const list = layout === "list";
  return (
    <li
      className={cn("group relative isolate min-w-0", list ? rowStyle : "flex flex-col text-center")}
      title={list && project.publication ? comicStatsTitle(project.publication) : undefined}
    >
      <ProjectReadAction project={project} />
      <ProjectCover project={project} portrait className={list ? "rounded-lg" : undefined} />
      {list ? <ProjectRowDetails project={project} /> : <ProjectGridDetails project={project} />}
    </li>
  );
}
