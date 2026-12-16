import { Cloud, HardDrive, PanelsTopLeft, Smartphone } from "lucide-react";
import { ProjectCover } from "@/components/comics/creations/project-cover";
import type { SavedProject } from "@/lib/comic/cloud";
import { comicPages, comicSequences, formatComicDate } from "@/lib/comic/format";
import type { DraftSummary } from "@/lib/comic/storage";
import { cn } from "@/lib/utils";
import type { StudioSearch } from "./project-tab";

type Props = {
  project: SavedProject | DraftSummary;
  title: string;
  state?: "Actif" | "Ouvert";
  onOpen: (search: StudioSearch) => void;
};

export function OpenProjectRow({ project, title, state, onOpen }: Props) {
  const { pageCount, webtoon, updatedAt } = project;
  const saved = "_id" in project;
  const Icon = webtoon ? Smartphone : PanelsTopLeft;
  const Source = saved ? Cloud : HardDrive;
  const source = saved ? "Sur le compte" : "Sur cet appareil";
  return (
    <button
      type="button" aria-current={state === "Actif" || undefined}
      onClick={() => onOpen(saved ? { projet: project._id } : { brouillon: project.draftId })}
      className="group flex h-[50px] w-full shrink-0 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-left hover:bg-muted focus-visible:-outline-offset-2"
    >
      {saved && project.hasThumbnail ? (
        <ProjectCover project={project} portrait className="h-9 w-[26px] shrink-0 rounded-sm" />
      ) : (
        <span className="grid h-9 w-[26px] shrink-0 place-items-center rounded-sm border bg-muted text-muted-foreground">
          <Icon className="size-3.5" aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span title={title} className="block truncate text-[13px] leading-5 font-semibold">{title}</span>
        <span className="block truncate text-[11px] leading-4 text-muted-foreground">
          {webtoon ? comicSequences(pageCount) : comicPages(pageCount)}
          {updatedAt && ` · ${formatComicDate(updatedAt, true)}`}
        </span>
      </span>
      {state && (
        <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] leading-4 font-medium",
          state === "Actif" ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>
          {state}
        </span>
      )}
      <span title={source} className="text-muted-foreground">
        <Source className="size-3.5" aria-label={source} />
      </span>
    </button>
  );
}
