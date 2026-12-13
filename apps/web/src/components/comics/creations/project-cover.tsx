import { useQuery } from "@tanstack/react-query";
import { ImageOff, Maximize2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useObjectUrl } from "@/hooks/use-object-url";
import { loadComicDraft, type SavedProject } from "@/lib/comic/cloud";
import { loadThumbnail } from "@/lib/comic/thumbnail";
import { cn } from "@/lib/utils";
import { ComicLoading } from "../comic-layout";
import { PagePreview, PreviewDialog } from "../page-preview";

function SavedPages({ project }: { project: SavedProject }) {
  const { data, isError, refetch } = useQuery({
    queryKey: ["project-preview", project.ownerId, project._id, project.revision],
    queryFn: ({ signal }) => loadComicDraft(project, signal),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  if (isError) return (
    <div className="grid place-content-center justify-items-center gap-3 p-5 text-sm">
      <p role="alert">Impossible d’ouvrir les planches.</p>
      <Button className="rounded-lg" onClick={() => void refetch()}>Réessayer</Button>
    </div>
  );
  return data ? <PagePreview pages={data.pages} /> : <ComicLoading label="Chargement des planches…" />;
}

type CoverProps = { project: SavedProject; className?: string; fullBleed?: boolean; disabled?: boolean };
const coverLayout = "@container/cover relative flex items-center justify-center overflow-hidden";

export function ProjectCover({ project, className, fullBleed, disabled }: CoverProps) {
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
  }, [fullBleed]);

  const { data, isError } = useQuery({
    queryKey: ["project-thumbnail", project.ownerId, project._id, project.revision],
    queryFn: ({ signal }) => loadThumbnail(project, signal),
    enabled: visible,
    staleTime: Infinity,
    retry: false,
  });
  const image = useObjectUrl(data);
  const thumbnail = image ? (
    <img
      alt="" src={image} draggable={false} decoding="async"
      className={fullBleed
        ? "absolute inset-0 size-full object-cover object-top"
        : "max-h-full max-w-full shadow-md ring-1 ring-foreground/5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover/cover:scale-[1.035]"
      }
    />
  ) : isError ? (
    <span className={cn("grid justify-items-center gap-2 text-xs font-medium", fullBleed && "absolute inset-x-0 top-[27%]")}>
      <ImageOff className="size-5" aria-hidden="true" />
      <span className="hidden @min-[10rem]/cover:inline">Miniature indisponible</span>
    </span>
  ) : (
    <Skeleton className={cn(
      "motion-reduce:animate-none",
      fullBleed ? "absolute inset-0 bg-white/10" : "aspect-[5/7] h-full max-w-full rounded-sm bg-card/60",
    )} />
  );

  if (fullBleed) {
    return (
      <div ref={setCoverRef} className={cn(
        coverLayout,
        "bg-[#211e1c] bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--brand)_20%,#211e1c),transparent_70%)] text-white/80",
        className,
      )}>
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
      <PreviewDialog title={project.title}>
        <SavedPages key={project.revision} project={project} />
      </PreviewDialog>
    </Dialog>
  );
}
