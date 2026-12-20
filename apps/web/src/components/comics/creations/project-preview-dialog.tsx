import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { comicActionMessage, loadComicDraft, type SavedProject } from "@/lib/comic/cloud";
import type { Comic } from "@/lib/comic/model";
import { ComicLoading } from "../comic-layout";
import { PagePreview, PreviewDialog } from "../page-preview";

export function SavedPages({ project, footer }: { project: SavedProject; footer?: (comic: Comic) => ReactNode }) {
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["project-preview", project.ownerId, project._id, project.revision],
    queryFn: ({ signal }) => loadComicDraft(project, signal),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });

  if (isError) {
    return (
      <div className="grid place-content-center justify-items-center gap-3 p-5 text-sm">
        <p role="alert">{comicActionMessage(error, "Impossible d’ouvrir les planches.")}</p>
        <Button className="rounded-lg" onClick={() => void refetch()}>Réessayer</Button>
      </div>
    );
  }

  if (!data) return <ComicLoading label="Chargement des planches…" />;
  return (
    <>
      <PagePreview key={project.revision} webtoon={data.webtoon} pages={data.pages} />
      {footer?.(data)}
    </>
  );
}

export function ProjectPreviewDialog({ project }: { project: SavedProject }) {
  return (
    <PreviewDialog title={project.title}>
      <SavedPages project={project} />
    </PreviewDialog>
  );
}
