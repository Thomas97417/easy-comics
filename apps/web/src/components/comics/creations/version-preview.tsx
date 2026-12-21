import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useQuery } from "@tanstack/react-query";
import { useQuery as useConvexQuery } from "convex/react";
import { History, PencilLine } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import type { SavedProject } from "@/lib/comic/cloud";
import type { Comic } from "@/lib/comic/model";
import { versionSource, type ChapterVersion } from "@/lib/comic/versions";
import { ComparisonContent } from "./comparison/comparison-content";
import { useProjectPreview } from "./project-preview-dialog";

type Props = {
  project: SavedProject;
  version: ChapterVersion;
  draft?: Comic;
  onClose: () => void;
};

export function VersionPreview({ project, version, draft, onClose }: Props) {
  const images = useConvexQuery(api.comics.versions.images, version.number
    ? { projectId: project._id, versionId: version.id } : "skip");
  const saved = useProjectPreview(project, !draft);
  const shared = !draft && !version.number && version.sourceRevision === project.revision;
  const backup = useQuery({
    queryKey: ["version-preview", project.ownerId, project._id, version.id],
    queryFn: ({ signal }) => versionSource(project, version, signal),
    enabled: !version.number && !shared, staleTime: Infinity, gcTime: 0, retry: false,
  });
  const current = draft ?? saved.source;
  const archive = version.number ? images && { images, title: version.title, webtoon: project.webtoon }
    : shared ? saved.source : backup.data;
  const draftTitle = draft?.title ?? project.title;

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <ComparisonContent
        title="Comparer"
        description={version.title === draftTitle ? draftTitle : `${version.title} → ${draftTitle}`}
        webtoon={project.webtoon}
        count={Math.max(images?.length ?? backup.data?.pages.length ?? version.pageCount, current?.pages.length ?? project.pageCount)}
        left={{
          label: version.number ? `Version ${version.number}` : "Sauvegarde", icon: History, source: archive,
          error: shared ? saved.error : backup.isError && <p role="alert">Impossible de charger cette version.</p>,
        }}
        right={{ label: "Brouillon actuel", icon: PencilLine, source: current, error: saved.error }}
      />
    </Dialog>
  );
}
