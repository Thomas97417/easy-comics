import { Link } from "@tanstack/react-router";
import { Clock3, Files, Globe, LockKeyhole, PencilLine, Send } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import type { SavedProject } from "@/lib/comic/cloud";
import { comicPages, formatComicDate } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import type { CollectionLayout } from "../layout-toggle";
import { ProjectCover } from "./project-cover";
import { ProjectPreviewDialog } from "./project-preview-dialog";

type Props = { project: SavedProject; layout: CollectionLayout | "single" };

const cardReader = "absolute inset-0 z-10 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white";

function ProjectReadAction({ project }: { project: SavedProject }) {
  const { title, publicationId } = project;
  const label = `Lire ${title}`;

  if (publicationId) {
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
  const { _id, title, pageCount, updatedAt, publicationId } = project;
  const single = layout === "single";
  const list = layout === "list";
  const status = publicationId ? "Publié" : "Privé";
  const StatusIcon = publicationId ? Globe : LockKeyhole;
  return (
    <li className={cn(
      "relative isolate flex min-w-0 flex-col justify-end overflow-hidden rounded-xl bg-black text-white",
      "shadow-lg shadow-black/15 ring-1 ring-foreground/10 focus-within:ring-ring hover:ring-brand/60 motion-safe:transition-shadow",
      layout === "grid" && "aspect-[3/4] min-h-80 max-h-136",
      single && "min-h-[clamp(23rem,70cqw,30rem)]",
      list && "min-h-60 @min-[36rem]/projects:min-h-50",
    )}>
      <ProjectCover project={project} fullBleed className={cn(
        "absolute inset-0 size-full",
        single && "@min-[36rem]/projects:[&>img]:object-[center_30%]",
        list && "[&>img]:object-[center_45%]",
      )} />
      <ProjectReadAction project={project} />
      <Link
        to="/atelier"
        search={{ projet: _id }}
        aria-label={`Modifier ${title} · ${status}`}
        title="Modifier le projet"
        className={cn(
          "absolute top-3.5 left-3.5 z-30 inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-[10px] font-bold tracking-widest uppercase",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-safe:transition-colors",
          publicationId
            ? "border-brand bg-brand text-brand-foreground hover:border-white hover:bg-white"
            : "border-white/25 bg-black/70 text-white backdrop-blur-md hover:bg-white/20",
        )}
      >
        <StatusIcon className="size-3" aria-hidden="true" />
        {status}
        <span aria-hidden="true" className="ml-0.5 border-l border-current/25 pl-1.5">
          <PencilLine className="size-3.5" />
        </span>
      </Link>
      <div className={cn(
        "pointer-events-none relative z-20 grid min-w-0 gap-3 p-4",
        "before:absolute before:inset-x-0 before:-top-20 before:bottom-0 before:-z-10",
        "before:bg-[linear-gradient(to_bottom,transparent,rgb(0_0_0/0.32)_2.5rem,rgb(0_0_0/0.76)_5rem,rgb(0_0_0/0.96))]",
        single && "gap-4 p-5 @min-[30rem]/projects:p-7",
        single && "@min-[42rem]/projects:before:mask-r-from-60%",
        list && !publicationId && "@min-[36rem]/projects:grid-cols-[minmax(0,1fr)_auto] @min-[36rem]/projects:items-end",
      )}>
        <div className={cn("min-w-0", single && "@min-[42rem]/projects:max-w-[58%]")}>
          <h3 className={cn(
            "line-clamp-2 text-[1.375rem] leading-tight font-extrabold tracking-tight wrap-anywhere",
            single && "text-3xl @min-[30rem]/projects:text-4xl",
            list && "text-xl",
          )}>{title}</h3>
          <div className={cn("mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-white/85", single && "mt-2 text-sm")}>
            <span className="inline-flex items-center gap-1.5">
              <Files aria-hidden="true" className="size-4 shrink-0" /> {comicPages(pageCount)}
            </span>
            <time className="inline-flex items-center gap-1.5" dateTime={new Date(updatedAt).toISOString()}>
              <Clock3 className="size-4 shrink-0" aria-hidden="true" />
              <span>
                <span className={cn("sr-only", single && "@min-[30rem]/projects:not-sr-only")}>Modifié le </span>
                {formatComicDate(updatedAt, !single)}
              </span>
            </time>
          </div>
        </div>
        {!publicationId && (
          <Link
            to="/mes-creations" search={{ publier: _id }} aria-label={`Publier ${title}`}
            className={cn(
              buttonVariants({ variant: "brand" }),
              "pointer-events-auto h-11 w-fit gap-1.5 rounded-md px-3 text-[13px] font-semibold shadow-none",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
            )}
          >
            <Send className="size-4" aria-hidden="true" /> Publier
          </Link>
        )}
      </div>
    </li>
  );
}
