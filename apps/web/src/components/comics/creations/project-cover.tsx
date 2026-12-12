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

type CoverProps = { project: SavedProject; className?: string; compact?: boolean; disabled?: boolean };

export function ProjectCover({ project, className, compact, disabled }: CoverProps) {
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

  return (
    <Dialog>
      <DialogTrigger
        ref={ref}
        disabled={disabled}
        className={cn(
          "relative bg-muted group/cover @container/cover flex cursor-zoom-in items-center justify-center overflow-hidden p-4 focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-ring",
          compact && "p-2", className,
        )}
        aria-label={`Aperçu de ${project.title}`}
      >
        {image ? (
          <img
            alt="" src={image} draggable={false}
            className="max-h-full max-w-full shadow-md ring-1 ring-foreground/5 motion-safe:transition-transform motion-safe:group-hover/cover:scale-[1.04]"
          />
        ) : isError ? (
          <span className="grid justify-items-center gap-2 text-xs font-medium text-muted-foreground">
            <ImageOff className="size-5" aria-hidden="true" />
            <span className="hidden @min-[10rem]/cover:inline">Miniature indisponible</span>
          </span>
        ) : <Skeleton className="aspect-[5/7] h-full max-w-full rounded-sm bg-card/60" />}
        <span aria-hidden="true" className="absolute right-2.5 bottom-2.5 hidden size-8 place-items-center rounded-md border bg-card text-foreground transition-colors group-hover/cover:bg-secondary group-hover/cover:text-secondary-foreground @min-[10rem]/cover:grid">
          <Maximize2 className="size-4" />
        </span>
      </DialogTrigger>
      <PreviewDialog title={project.title}>
        <SavedPages key={project.revision} project={project} />
      </PreviewDialog>
    </Dialog>
  );
}
