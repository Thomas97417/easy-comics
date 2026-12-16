import { ChevronRight, Cloud, HardDrive, LockKeyhole, PanelsTopLeft, Smartphone } from "lucide-react";
import { ProjectCover } from "@/components/comics/creations/project-cover";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { comicChapters, comicPages, comicSequences, formatComicDate } from "@/lib/comic/format";
import type { PickerProject } from "@/lib/comic/project-groups";
import { projectKey, type StudioSearch } from "@/lib/comic/studio-session";
import { cn } from "@/lib/utils";

export type ProjectRow = PickerProject & { title: string; state?: "Actif" | "Ouvert" };
type Open = { onOpen: (search: StudioSearch) => void };

function Cover({ project }: Pick<PickerProject, "project">) {
  if ("_id" in project && project.hasThumbnail) {
    return <ProjectCover project={project} portrait className="h-9 w-[26px] shrink-0 rounded-sm" />;
  }
  const Icon = project.webtoon ? Smartphone : PanelsTopLeft;
  return (
    <span className="grid h-9 w-[26px] shrink-0 place-items-center rounded-sm border bg-muted text-muted-foreground">
      <Icon className="size-3.5" aria-hidden="true" />
    </span>
  );
}

function TabBadge({ state }: Pick<ProjectRow, "state">) {
  if (!state) return null;
  return (
    <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] leading-4 font-medium",
      state === "Actif" ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>
      {state}
    </span>
  );
}

const rowStyle = "group flex h-[50px] w-full shrink-0 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-left hover:bg-muted focus-visible:-outline-offset-2";

export function OpenProjectRow({ item, onOpen, nested }: Open & { item: ProjectRow; nested?: boolean }) {
  const { project, title, state, search, draft, chapter } = item;
  const { pageCount, webtoon, updatedAt } = project;
  const saved = "_id" in project;
  const Source = saved ? Cloud : HardDrive;
  const source = saved ? "Sur le compte" : "Sur cet appareil";
  return (
    <button
      type="button" aria-current={state === "Actif" || undefined}
      onClick={() => onOpen(search)} className={rowStyle}
    >
      <Cover project={project} />
      <span className="min-w-0 flex-1">
        <span title={title} className="block truncate text-[13px] leading-5 font-semibold">
          {chapter !== undefined && <span className="font-medium text-muted-foreground">Ch. {chapter} · </span>}
          {title}
        </span>
        <span className="block truncate text-[11px] leading-4 text-muted-foreground">
          {draft && (nested || saved) && <span className="text-primary">Brouillon · </span>}
          {saved && project.scheduledAt && "Programmé · "}
          {webtoon ? comicSequences(pageCount) : comicPages(pageCount)}
          {updatedAt && ` · ${formatComicDate(updatedAt, true)}`}
        </span>
      </span>
      {saved && project.publicationIsPrivate && <LockKeyhole className="size-3.5 text-muted-foreground" aria-label="Privé" />}
      <TabBadge state={state} />
      <span title={source} className="text-muted-foreground">
        <Source className="size-3.5" aria-label={source} />
      </span>
    </button>
  );
}

export function OpenSeriesRow({ title, items, defaultOpen, onOpen }: Open & {
  title: string; items: ProjectRow[]; defaultOpen: boolean;
}) {
  const drafts = items.filter((item) => item.draft).length;
  const chapters = items.length - drafts;
  const active = items.some((item) => item.state === "Actif");
  const opened = items.some((item) => item.state === "Ouvert");
  return (
    <Collapsible defaultOpen={defaultOpen} className="shrink-0">
      <CollapsibleTrigger className={cn(rowStyle, "aria-expanded:bg-muted")}>
        <span className="relative mr-1 shrink-0">
          <span className="absolute inset-y-0.5 -right-1 left-1 rounded-sm border border-input bg-muted" />
          <span className="relative block"><Cover project={items[0]!.project} /></span>
        </span>
        <span className="min-w-0 flex-1">
          <span title={title} className="block truncate text-[13px] leading-5 font-semibold">
            <span className="sr-only">Série · </span>{title}
          </span>
          <span className="block truncate text-[11px] leading-4 text-muted-foreground">
            {chapters > 0 && comicChapters(chapters)}
            {drafts > 0 && <span className="text-primary">{chapters > 0 && " · "}{drafts} brouillon{drafts > 1 && "s"}</span>}
          </span>
        </span>
        <TabBadge state={active ? "Actif" : opened ? "Ouvert" : undefined} />
        <ChevronRight className="size-4 shrink-0 text-muted-foreground group-aria-expanded:rotate-90 motion-safe:transition-transform" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="my-1 ml-5 border-l pl-1.5">
          {items.map((item) => <OpenProjectRow key={projectKey(item.search)} item={item} nested onOpen={onOpen} />)}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
