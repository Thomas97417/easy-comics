import { Link } from "@tanstack/react-router";
import { Clock3, Files } from "lucide-react";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { publicationStatus, unpublished } from "@/lib/comic/versions";
import { comicSequences, comicPages, formatComicDate } from "@/lib/comic/format";
import { compactNumber } from "@/lib/format-count";
import type { CollectionLayout } from "../layout-toggle";
import { PortraitCaption } from "../publication-portrait";
import { ProjectActions } from "./project-actions";
import { ProjectCover } from "./project-cover";
import { ProjectPreviewDialog } from "./project-preview-dialog";
import { ProjectRowDetails, type ListedProject } from "./project-row-details";

type Props = { project: ListedProject; layout: CollectionLayout };

const cardReader = "absolute inset-0 z-10 cursor-pointer rounded-xl focus-visible:outline-offset-4";

function ProjectReadAction({ project }: { project: ListedProject }) {
  const { title, publicationId } = project;
  const label = `Lire ${title}`;

  if (publicationId && !project.publicationIsPrivate && !unpublished(project)) {
    return <Link to="/publications/$publicationId" params={{ publicationId }} aria-label={label} className={cardReader} />;
  }

  return (
    <Dialog>
      <DialogTrigger aria-label={`Aperçu du brouillon de ${title}`} className={cardReader} />
      <ProjectPreviewDialog project={project} />
    </Dialog>
  );
}

function ProjectGridDetails({ project }: { project: ListedProject }) {
  const { title, pageCount, updatedAt } = project;
  const pages = project.webtoon ? comicSequences(pageCount) : comicPages(pageCount);
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <p className="mt-2 text-xs font-semibold text-primary">{publicationStatus(project)}</p>
      <PortraitCaption title={unpublished(project) ? `Brouillon · ${title}` : title} list={false}>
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
      {unpublished(project) && project.publicationId && !project.publicationIsPrivate && (
        <Link to="/publications/$publicationId" params={{ publicationId: project.publicationId }}
          className="relative z-20 mt-1 line-clamp-2 py-1 text-xs font-semibold underline underline-offset-2">
          Lire la v{project.publicationVersion} · {project.publication?.title}
        </Link>
      )}
      <ProjectActions project={project} list={false} />
    </div>
  );
}

export function ProjectCard({ project, layout }: Props) {
  if (layout === "list") return (
    <li className="min-w-0 rounded-xl border bg-card p-4 sm:px-5">
      <ProjectRowDetails project={project} />
    </li>
  );
  return (
    <li className="group relative isolate flex min-w-0 flex-col text-center">
      <ProjectReadAction project={project} />
      <ProjectCover project={project} portrait />
      <ProjectGridDetails project={project} />
    </li>
  );
}
