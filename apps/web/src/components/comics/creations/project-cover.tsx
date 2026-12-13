import { useQuery } from "@tanstack/react-query";
import { ImageOff, Maximize2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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

export function ProjectCover({ project, className, fullBleed, disabled }: CoverProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const { data, isError } = useQuery({
    queryKey: ["project-thumbnail", project.ownerId, project._id, project.revision],
    queryFn: ({ signal }) => loadThumbnail(project, signal),
    enabled: visible,
    staleTime: Infinity,
    retry: false,
  });
  const image = useObjectUrl(data);
  const previewLabel = `Aperçu de ${project.title}`;

  return (
    <Dialog>
      <DialogTrigger
        ref={ref}
        disabled={disabled}
        className={cn(
          "group/cover @container/cover relative flex cursor-zoom-in items-center justify-center overflow-hidden focus-visible:outline-3 focus-visible:-outline-offset-4",
          fullBleed
            ? "bg-[#211e1c] bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--brand)_20%,#211e1c),transparent_70%)] text-white/80 focus-visible:outline-white"
            : "bg-muted p-4 text-muted-foreground focus-visible:outline-ring",
          className,
        )}
        aria-label={previewLabel}
        title={fullBleed ? previewLabel : undefined}
      >
        {image ? (
          <img
            alt="" src={image} draggable={false} decoding="async"
            className={cn(
              "motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover/cover:scale-[1.035]",
              fullBleed ? "absolute inset-0 size-full origin-top object-cover object-top" : "max-h-full max-w-full shadow-md ring-1 ring-foreground/5",
            )}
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
        )}
        <span aria-hidden="true" className={cn(
          "absolute grid place-items-center rounded-md border motion-safe:transition-colors",
          fullBleed
            ? "top-3.5 right-3.5 size-11 border-white/30 bg-black/65 text-white backdrop-blur-md group-hover/cover:bg-white group-hover/cover:text-brand-foreground group-focus-visible/cover:bg-white group-focus-visible/cover:text-brand-foreground"
            : "right-2.5 bottom-2.5 hidden size-8 bg-card text-foreground group-hover/cover:bg-secondary group-hover/cover:text-secondary-foreground @min-[10rem]/cover:grid",
        )}>
          <Maximize2 className="size-4" />
        </span>
      </DialogTrigger>
      <PreviewDialog title={project.title}>
        <SavedPages key={project.revision} project={project} />
      </PreviewDialog>
    </Dialog>
  );
}
