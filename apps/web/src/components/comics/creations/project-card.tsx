import { Link } from "@tanstack/react-router";
import { Clock3, Files } from "lucide-react";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import type { SavedProject } from "@/lib/comic/cloud";
import { comicPages, formatComicDate } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import type { CollectionLayout } from "../layout-toggle";
import { PortraitCaption, portraitList } from "../publication-portrait";
import { ProjectActions } from "./project-actions";
import { ProjectCover } from "./project-cover";
import { ProjectPreviewDialog } from "./project-preview-dialog";

type Props = { project: SavedProject; layout: CollectionLayout };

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

export function ProjectCard({ project, layout }: Props) {
  const { title, pageCount, updatedAt } = project;
  const list = layout === "list";
  const pages = comicPages(pageCount);
  return (
    <li className={cn("group relative isolate min-w-0", list ? portraitList : "flex flex-col text-center")}>
      <ProjectReadAction project={project} />
      <ProjectCover project={project} portrait />
      <div className="flex min-w-0 flex-1 flex-col">
        <PortraitCaption title={title} list={list}>
          <span className="inline-flex items-center gap-1" title={pages}>
            <Files aria-hidden="true" className="size-3.5" />
            <span aria-hidden="true" className="@min-[13rem]:hidden">{pageCount}</span>
            <span className="sr-only @min-[13rem]:not-sr-only">{pages}</span>
          </span>
          <time className="inline-flex items-center gap-1" dateTime={new Date(updatedAt).toISOString()}>
            <Clock3 aria-hidden="true" className="size-3.5" />
            <span><span className="sr-only">Modifié le </span>{formatComicDate(updatedAt, true)}</span>
          </time>
        </PortraitCaption>
        <ProjectActions project={project} list={list} />
      </div>
    </li>
  );
}
