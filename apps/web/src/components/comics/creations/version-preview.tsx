import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useQuery } from "@tanstack/react-query";
import { useQuery as useConvexQuery } from "convex/react";
import { Columns2, History, PencilLine } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { loadComicDraft, type SavedProject } from "@/lib/comic/cloud";
import { clamp } from "@/lib/comic/geometry";
import type { Comic } from "@/lib/comic/model";
import { versionSource, type ChapterVersion } from "@/lib/comic/versions";
import { cn } from "@/lib/utils";
import { PageNavigation } from "../page-preview";
import { ZoomControls } from "../zoom-controls";
import { ComparisonPane } from "./comparison/comparison-pane";
import { useComparisonScroll } from "./comparison/use-comparison-scroll";

type Props = {
  project: SavedProject;
  version: ChapterVersion;
  draft?: Comic;
};

function useSources({ project, version, draft }: Props) {
  const images = useConvexQuery(api.comics.versions.images, version.number
    ? { projectId: project._id, versionId: version.id } : "skip");
  const key = ["version-preview", project.ownerId, project._id];
  const saved = useQuery({
    queryKey: [...key, project.revision],
    queryFn: ({ signal }) => loadComicDraft(project, signal),
    enabled: !draft, staleTime: Infinity, gcTime: 0, retry: false,
  });
  const backup = useQuery({
    queryKey: [...key, version.id],
    queryFn: ({ signal }) => versionSource(project, version, signal),
    enabled: !version.number, staleTime: Infinity, gcTime: 0, retry: false,
  });
  const current = draft ?? saved.data;
  const archive = version.number ? images && { images, title: version.title, webtoon: project.webtoon } : backup.data;
  return {
    archive: { source: archive, error: backup.isError },
    draft: { source: current, error: !draft && saved.isError },
    count: Math.max(images?.length ?? backup.data?.pages.length ?? version.pageCount, current?.pages.length ?? project.pageCount),
  };
}

type Mode = "archive" | "both" | "draft";

export function VersionPreview({ onClose, ...props }: Props & { onClose: () => void }) {
  const { project, version, draft } = props;
  const sources = useSources(props);
  const [mode, setMode] = useState<Mode>("both");
  const [zoom, setZoom] = useState(100);
  const [selected, setSelected] = useState(0);
  const index = clamp(selected, 0, Math.max(0, sources.count - 1));
  const viewport = useComparisonScroll(!!project.webtoon);
  const versionLabel = version.number ? `Version ${version.number}` : "Sauvegarde";
  const draftTitle = draft?.title ?? project.title;
  const title = version.title === draftTitle ? draftTitle : `${version.title} → ${draftTitle}`;
  const modes = [
    { id: "archive", label: versionLabel, icon: History },
    { id: "both", label: "Côte à côte", icon: Columns2 },
    { id: "draft", label: "Brouillon actuel", icon: PencilLine },
  ] as const;

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (["+", "=", "-", "0"].includes(event.key)) {
      event.preventDefault();
      setZoom(event.key === "0" ? 100 : clamp(zoom + (event.key === "-" ? -25 : 25), 50, 300));
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent onKeyDown={onKeyDown} className={cn(
        "h-[94dvh] max-w-[96vw] grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)_auto]",
        "gap-0 overflow-hidden rounded-lg border p-0 ring-0 sm:max-w-[min(96vw,1440px)]",
        "[&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-2 [&>[data-slot=dialog-close]]:size-9",
      )}>
        <header className="flex items-center justify-between gap-2 border-b py-3 pr-12 pl-3 sm:gap-4 sm:pl-6">
          <div className="min-w-0">
            <DialogTitle className="comic-type text-xl sm:text-2xl">Comparer</DialogTitle>
            <DialogDescription title={title} className="truncate text-xs sm:text-sm">{title}</DialogDescription>
          </div>
          <div className="shrink-0 rounded-lg border bg-background">
            <ZoomControls zoom={zoom} changeZoom={setZoom} />
          </div>
        </header>
        <div role="group" aria-label="Affichage" className="grid grid-cols-[1fr_auto_1fr] items-center justify-items-center gap-1 border-b p-2">
          {modes.map(({ id, label, icon: Icon }) => (
            <Button key={id} aria-pressed={mode === id} aria-label={label} title={label}
              variant={mode === id ? "secondary" : "ghost"} onClick={() => setMode(id)}
              className="h-9 rounded-md px-2 sm:px-4">
              <Icon className={id !== "both" ? "hidden sm:block" : undefined} />
              <span className={id === "both" ? "hidden sm:inline" : undefined}>{label}</span>
            </Button>
          ))}
        </div>
        <div className={cn("grid min-h-0 grid-rows-1 gap-px bg-border", mode === "both" ? "grid-cols-2" : "grid-cols-1")}>
          {mode !== "draft" && <ComparisonPane {...sources.archive} label={versionLabel} index={index} zoom={zoom} viewport={viewport} />}
          {mode !== "archive" && <ComparisonPane {...sources.draft} label="Brouillon actuel" index={index} zoom={zoom} viewport={viewport} />}
        </div>
        {!project.webtoon && <PageNavigation index={index} count={sources.count} setIndex={setSelected} />}
      </DialogContent>
    </Dialog>
  );
}
