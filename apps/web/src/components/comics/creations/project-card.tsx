import { Link } from "@tanstack/react-router";
import { BookOpen, Clock3, Files, Globe, LockKeyhole, PencilLine, Send } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { SavedProject } from "@/lib/comic/cloud";
import { comicPages, formatComicDate } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { creationButton, publishButton, readButton } from "./creation-ui";
import { ProjectCover } from "./project-cover";

type Props = { project: SavedProject; layout: "single" | "grid" | "list" };

function ProjectActions({ project: { _id, title, publicationId }, layout }: Props) {
  const size = cn(
    "h-10 gap-1.5 px-2 text-[13px]",
    layout === "single" && "@xl:h-11 @xl:gap-2 @xl:px-5 @xl:text-sm",
    layout === "list" && "h-9 px-1 text-xs @xl:px-3",
  );
  return (
    <div className={cn(
      "mt-auto grid grid-cols-2 gap-2.5 pt-3.5",
      layout === "single" && "@xl:mt-6 @xl:flex @xl:gap-3 @xl:pt-0",
      layout === "list" && "pt-3 @xl:my-auto @xl:pt-0",
    )}>
      <Link to="/atelier" search={{ projet: _id }} aria-label={`Modifier ${title}`} className={cn(buttonVariants({ variant: "outline" }), creationButton, size)}>
        <PencilLine className="size-4" aria-hidden="true" /> Modifier
      </Link>
      {publicationId ? (
        <Link to="/publications/$publicationId" params={{ publicationId }} aria-label={`Lire ${title}`} className={cn(buttonVariants(), readButton, size)}>
          <BookOpen className="size-4" aria-hidden="true" /> Lire
        </Link>
      ) : (
        <Link to="/mes-creations" search={{ publier: _id }} aria-label={`Publier ${title}`} className={cn(buttonVariants(), publishButton, size)}>
          <Send className="size-4" aria-hidden="true" /> Publier
        </Link>
      )}
    </div>
  );
}

export function ProjectCard({ project, layout }: Props) {
  const { title, pageCount, updatedAt, publicationId } = project;
  const single = layout === "single";
  const list = layout === "list";
  const StatusIcon = publicationId ? Globe : LockKeyhole;
  return (
    <li className={cn(
      "project-tile creation-panel relative grid min-w-0 grid-cols-1 grid-rows-[auto_1fr] overflow-hidden rounded-lg bg-card",
      single && "@xl:grid-cols-[42%_minmax(0,1fr)] @xl:grid-rows-1",
      list && "grid-cols-[24%_minmax(0,1fr)] grid-rows-1 @xl:grid-cols-[7rem_minmax(0,1fr)]",
    )}>
      <ProjectCover
        project={project} compact={list}
        className={cn(
          "h-56 border-b-2 border-(--site-ink)",
          layout === "grid" && "@min-[49rem]/projects:h-50",
          single && "@xl:h-full @xl:min-h-80 @xl:border-r-2 @xl:border-b-0 @xl/projects:[&>img]:max-h-68",
          list && "h-full min-h-32 border-r-2 border-b-0 @xl:min-h-28 [&>img]:max-h-24",
        )}
      />
      <div className={cn(
        "flex min-w-0 flex-col px-3.5 pt-3.5 pb-4",
        single && "justify-center p-5 @xl:p-7 @2xl:p-8",
        list && "justify-center p-3 pb-4 @xl:flex-row @xl:items-center @xl:gap-3 @xl:p-4",
      )}>
        <div className={cn("min-w-0", list && "@xl:flex-1")}>
          <span className={cn(
            "inline-flex items-center gap-1.5 rounded-[4px] border-[1.5px] border-(--site-ink) px-2 py-1 text-[10px] leading-none font-black tracking-wider text-(--site-ink) uppercase",
            layout === "grid" && "pointer-events-none absolute top-3 left-2.5 -rotate-3 shadow-[1px_2px_var(--site-ink)]",
            publicationId ? "bg-white" : "bg-(--site-yellow)",
          )}>
            <StatusIcon className={cn("size-3", publicationId && "fill-(--site-blue)")} strokeWidth={2.5} aria-hidden="true" />
            {publicationId ? "Publié" : "Privé"}
          </span>
          <h3 title={title} className={cn(
            "line-clamp-2 text-lg leading-tight font-extrabold tracking-tight wrap-anywhere",
            single && "mt-2 line-clamp-3 text-2xl @xl:mt-3 @xl:text-[1.75rem]",
            list && "mt-1 text-base",
          )}>{title}</h3>
          <div className={cn(
            "mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground",
            single && "text-[13px] @xl:mt-4 @xl:flex-col @xl:gap-2 @xl:text-sm",
          )}>
            <span className="inline-flex items-center gap-1.5"><Files aria-hidden="true" className="size-4" /> {comicPages(pageCount)}</span>
            <time className="inline-flex items-center gap-1.5" dateTime={new Date(updatedAt).toISOString()}>
              <Clock3 className="size-4 shrink-0" aria-hidden="true" />
              <span><span className={single ? "sr-only @xl:not-sr-only" : "sr-only"}>Modifié le </span>{formatComicDate(updatedAt, !single)}</span>
            </time>
          </div>
        </div>
        <ProjectActions project={project} layout={layout} />
      </div>
    </li>
  );
}
