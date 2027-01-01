import { useQuery } from "@tanstack/react-query";
import { useConvex } from "convex/react";
import { ImageOff, Maximize2, PanelsTopLeft, Smartphone } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useObjectUrl } from "@/hooks/use-object-url";
import type { SavedProject } from "@/lib/comic/cloud";
import type { Project } from "@/lib/comic/project-groups";
import { thumbnailQuery } from "@/lib/comic/thumbnail";
import { unpublished } from "@/lib/comic/versions";
import { cn } from "@/lib/utils";
import { PortraitCover, portraitImage, publicationPortraitFrame } from "../publication-portrait";
import { ProjectPreviewDialog } from "./project-preview-dialog";

type CoverProps = { className?: string; disabled?: boolean } & (
  { project: SavedProject; portrait?: false } | { project: Project; portrait: true }
);
const coverLayout = "@container/cover relative flex items-center justify-center overflow-hidden";

export function CreationCover({ project, className, lightweight }: { project: Project; className: string; lightweight?: boolean }) {
  if ("_id" in project && !project.hasThumbnail) {
    const cover = !unpublished(project) && project.live?.cover;
    if (cover) return <PortraitCover cover={cover} className={className} />;
    // L’accueil ne doit jamais télécharger une archive pour fabriquer sa miniature.
    if (lightweight) return <PortraitCover cover={null} className={className} />;
  }
  return <ProjectCover project={project} portrait className={className} />;
}

export function ProjectCover({ project, className, portrait, disabled }: CoverProps) {
  const client = useConvex();
  const coverRef = useRef<HTMLElement>(null);
  const setCoverRef = useCallback((element: HTMLElement | null) => {
    coverRef.current = element;
  }, []);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const cover = coverRef.current;
    if (!cover || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(cover);
    return () => observer.disconnect();
  }, [portrait]);

  const { data, isError } = useQuery({
    ...thumbnailQuery(client, project),
    enabled: visible,
  });
  const image = useObjectUrl(data ?? undefined);
  const Format = project.webtoon ? Smartphone : PanelsTopLeft;
  const thumbnail = image ? (
    <img
      alt="" src={image} draggable={false} decoding="async"
      className={portrait
        ? cn(portraitImage, "absolute inset-0 object-top")
        : "max-h-full max-w-full shadow-md ring-1 ring-foreground/5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover/cover:scale-[1.035]"
      }
    />
  ) : data === null || (isError && !("_id" in project)) ? (
    <Format className="size-5 @min-[8rem]/cover:size-8" aria-hidden="true" />
  ) : isError ? (
    <span className="grid justify-items-center gap-2 text-xs font-medium">
      <ImageOff className="size-5" aria-hidden="true" />
      <span className="hidden @min-[10rem]/cover:inline">Miniature indisponible</span>
    </span>
  ) : (
    <Skeleton className={cn(
      "motion-reduce:animate-none",
      portrait ? "absolute inset-0 bg-foreground/5" : "aspect-[5/7] h-full max-w-full rounded-sm bg-card/60",
    )} />
  );

  if (portrait) {
    return (
      <div ref={setCoverRef} className={cn(coverLayout, publicationPortraitFrame, "text-muted-foreground", className)}>
        {thumbnail}
      </div>
    );
  }

  return (
    <Dialog>
      <DialogTrigger
        ref={setCoverRef}
        disabled={disabled}
        className={cn(
          coverLayout,
          "group/cover cursor-zoom-in bg-muted p-4 text-muted-foreground focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-ring",
          className,
        )}
        aria-label={`Aperçu de ${project.title}`}
      >
        {thumbnail}
        <span aria-hidden="true" className="absolute right-2.5 bottom-2.5 hidden size-8 place-items-center rounded-md border bg-card text-foreground group-hover/cover:bg-secondary group-hover/cover:text-secondary-foreground @min-[10rem]/cover:grid motion-safe:transition-colors">
          <Maximize2 className="size-4" />
        </span>
      </DialogTrigger>
      <ProjectPreviewDialog project={project} />
    </Dialog>
  );
}
