import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { shortChapterTitle } from "@/lib/comic/format";
import { ChapterLabel, ChapterMenuContent } from "../projects/studio-chapter-menu";
import { IconButton } from "../studio-controls";
import type { useChapterNavigation } from "./use-chapter-navigation";

type Props = {
  editor: ComicEditor;
  navigation: NonNullable<ReturnType<typeof useChapterNavigation>>;
};

export function ChapterNavigation({ editor, navigation }: Props) {
  const menuAnchor = useRef<HTMLDivElement>(null);
  const { series, project, lists, number, open, setOpen, jump, busy, previous, next } = navigation;
  const { title, pages } = editor.comic;
  const name = shortChapterTitle(title, series.title, number);
  const label = `Chapitre ${number}` + (name ? " · " + name : "") +
    (project?.chapter ? "" : project?.scheduledAt ? " · Programmé" : " · Brouillon");
  return (
    <div ref={menuAnchor} role="group" aria-label="Navigation entre les chapitres"
      className="flex min-w-0 flex-1 items-center rounded-lg bg-muted/50 ring-1 ring-border ring-inset @min-[840px]/script:max-w-80">
      <IconButton size="icon-lg" label="Chapitre précédent" disabled={busy || previous === undefined}
        onClick={() => previous !== undefined && jump(previous)}><ChevronLeft /></IconButton>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger aria-label="Choisir un chapitre" aria-description={label} title={label}
          disabled={busy} render={<Button variant="ghost" size="lg"
            className="min-w-0 flex-1 justify-start gap-2 border-x-border px-2 hover:bg-muted dark:hover:bg-muted" />}>
          <span className="truncate"><ChapterLabel number={number} title={name} /></span>
          <ChevronDown className="ml-auto size-3.5 text-muted-foreground" />
        </DropdownMenuTrigger>
        {open && <ChapterMenuContent anchor={menuAnchor} className="w-(--anchor-width) min-w-0 rounded-lg ring-inset"
          series={series} lists={lists} chapter={project?.chapter} draftsOnly={navigation.draftsOnly}
          projectId={project?._id} scheduled={!!project?.scheduledAt}
          draftKey={editor.draftKey} pageCount={pages.length} title={title}
          onChoose={navigation.choose} onCurrent={navigation.current} />}
      </DropdownMenu>
      <IconButton size="icon-lg" label="Chapitre suivant" disabled={busy || next === undefined}
        onClick={() => next !== undefined && jump(next)}><ChevronRight /></IconButton>
    </div>
  );
}
