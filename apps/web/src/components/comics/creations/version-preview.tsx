import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useQuery } from "@tanstack/react-query";
import { useQuery as useConvexQuery } from "convex/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { loadComicDraft, type SavedProject } from "@/lib/comic/cloud";
import type { Comic } from "@/lib/comic/model";
import { versionSource, type ChapterVersion } from "@/lib/comic/versions";
import { cn } from "@/lib/utils";
import { ComicLoading } from "../comic-layout";
import { PagePreview, PreviewDialog } from "../page-preview";

type Props = {
  project: SavedProject;
  version: ChapterVersion;
  draft?: Comic;
};

function Content({ project, version, draft, current }: Props & { current: boolean }) {
  const rendered = !current && !!version.number;
  const images = useConvexQuery(api.comics.versions.images, rendered
    ? { projectId: project._id, versionId: version.id } : "skip");
  const source = useQuery({
    queryKey: ["version-preview", project.ownerId, project._id, current ? project.revision : version.id],
    queryFn: ({ signal }) => current ? loadComicDraft(project, signal) : versionSource(project, version, signal),
    enabled: !rendered && !(current && draft), gcTime: 0, retry: false,
  });
  const comic = current && draft || source.data;
  if (rendered && images) return (
    <div className="min-h-0 overflow-y-auto overscroll-contain bg-surround">
      <div className={cn("mx-auto", project.webtoon ? "max-w-96" : "max-w-2xl space-y-3 p-3")}>
        {images.map((url, index) => url
          ? <img key={index} loading="lazy" src={url} alt={`${version.title} · ${index + 1}`} className="block w-full" />
          : <p key={index}>Image indisponible</p>)}
      </div>
    </div>
  );
  if (comic) return <PagePreview pages={comic.pages} webtoon={comic.webtoon} />;
  return source.isError ? <p role="alert" className="p-5">Impossible de charger cette version.</p>
    : <ComicLoading label="Chargement des planches…" />;
}

export function VersionPreview({ onClose, ...props }: Props & { onClose: () => void }) {
  const [current, setCurrent] = useState(false);
  const { project, version, draft } = props;
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <PreviewDialog title={current ? draft?.title ?? project.title : version.title}>
        <div className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto]">
          <div className="flex flex-wrap justify-center gap-2 p-2">
            {([version.number ? `Version ${version.number}` : "Sauvegarde", "Brouillon actuel"]).map((label, index) => (
              <Button key={label} aria-pressed={current === !!index} variant={current === !!index ? "secondary" : "outline"}
                className="rounded-md" onClick={() => setCurrent(!!index)}>{label}</Button>
            ))}
          </div>
          <Content key={String(current)} current={current} {...props} />
        </div>
      </PreviewDialog>
    </Dialog>
  );
}
