import { Cloud, HardDrive } from "lucide-react";
import { comicPages, comicSequences, formatComicDate } from "@/lib/comic/format";
import type { Project } from "@/lib/comic/project-groups";
import { cn } from "@/lib/utils";

export function CreationSource({ project }: { project: Project }) {
  const saved = "_id" in project;
  const Icon = saved ? Cloud : HardDrive;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", saved ? "text-muted-foreground" : "text-primary")}>
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {saved ? "Sur mon compte" : "Sur cet appareil"}
    </span>
  );
}

export function CreationDetails({ project }: { project: Project }) {
  const { webtoon, pageCount, updatedAt } = project;
  const chapter = "_id" in project && project.chapter;
  return (
    <span className="block text-xs leading-relaxed font-medium text-muted-foreground">
      {chapter && <><strong className="text-foreground">Chapitre {chapter}</strong> · </>}
      {webtoon ? comicSequences(pageCount) : comicPages(pageCount)}
      {!chapter && updatedAt !== undefined && <> · <time dateTime={new Date(updatedAt).toISOString()}>
        <span className="sr-only">Modifié le </span>{formatComicDate(updatedAt, true)}
      </time></>}
    </span>
  );
}
