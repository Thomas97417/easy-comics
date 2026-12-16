import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { comicActionMessage, loadComicDraft, type SavedProject } from "@/lib/comic/cloud";
import { ComicLoading } from "../comic-layout";
import { PagePreview, PreviewDialog } from "../page-preview";

function SavedPages({ project }: { project: SavedProject }) {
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

  return data ? <PagePreview webtoon={data.webtoon} pages={data.pages} /> : <ComicLoading label="Chargement des planches…" />;
}

export function ProjectPreviewDialog({ project }: { project: SavedProject }) {
  return (
    <PreviewDialog title={project.title}>
      <SavedPages key={project.revision} project={project} />
    </PreviewDialog>
  );
}
