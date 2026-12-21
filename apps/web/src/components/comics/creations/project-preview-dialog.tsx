import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { comicActionMessage, loadComicDraft, type SavedProject } from "@/lib/comic/cloud";
import { ComicLoading } from "../comic-layout";
import { PagePreview, PreviewDialog } from "../page-preview";

export function useProjectPreview(project: SavedProject, enabled = true) {
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["project-preview", project.ownerId, project._id, project.revision],
    queryFn: ({ signal }) => loadComicDraft(project, signal),
    enabled, staleTime: Infinity, gcTime: 0, retry: false,
  });

  return {
    source: data,
    error: enabled && isError && (
      <div className="grid place-content-center justify-items-center gap-3 p-3 text-center text-sm">
        <p role="alert">{comicActionMessage(error, "Impossible d’ouvrir les planches.")}</p>
        <Button className="rounded-lg" onClick={() => void refetch()}>Réessayer</Button>
      </div>
    ),
  };
}

function SavedPages({ project }: { project: SavedProject }) {
  const { source, error } = useProjectPreview(project);
  if (error) return error;
  if (!source) return <ComicLoading label="Chargement des planches…" />;
  return <PagePreview key={project.revision} webtoon={source.webtoon} pages={source.pages} />;
}

export function ProjectPreviewDialog({ project }: { project: SavedProject }) {
  return (
    <PreviewDialog title={project.title}>
      <SavedPages project={project} />
    </PreviewDialog>
  );
}
