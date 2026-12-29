import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { shortChapterTitle, shortDraftTitle } from "@/lib/comic/format";
import { ChapterLabel, ChapterMenuContent, ChapterMenuItem } from "../projects/studio-chapter-menu";
import { IconButton, StudioMenu } from "../studio-controls";
import type { useChapterNavigation } from "./use-chapter-navigation";

type Props = {
  editor: ComicEditor;
  navigation: NonNullable<ReturnType<typeof useChapterNavigation>>;
};

export function ChapterTitle({ number, title }: { number?: number; title: string }) {
  const name = number ? shortChapterTitle(title, "", number) : title;
  const label = number ? `Chapitre ${number}` + (name ? " · " + name : "") : title;
  return (
    <span className="min-w-0 flex-1 truncate px-1 text-[13px]/9 font-semibold" title={label}>
      {number ? <ChapterLabel number={number} title={name} /> : title}
    </span>
  );
}

function LocalChapterMenu({ navigation, anchor, title }: {
  navigation: Extract<Props["navigation"], { series: undefined }>;
  anchor: RefObject<HTMLDivElement | null>;
  title: string;
}) {
  return (
    <StudioMenu anchor={anchor}
      className="studio-scroll-area w-(--anchor-width) min-w-56 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg ring-inset">
      <DropdownMenuGroup>
        <DropdownMenuLabel>Chapitres liés sur cet appareil</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {navigation.local.map(item => {
          const current = item.number === navigation.number;
          return (
            <ChapterMenuItem key={item.draftKey} number={item.number} current={current}
              title={current ? title : item.title} onClick={() => navigation.jump(item.number)} />
          );
        })}
      </DropdownMenuGroup>
    </StudioMenu>
  );
}

export function ChapterNavigation({ editor, navigation }: Props) {
  const menuAnchor = useRef<HTMLDivElement>(null);
  const { series, project, number, open, setOpen, jump, busy, previous, next } = navigation;
  const { title, pages } = editor.comic;
  const name = series && !project?.chapter && navigation.lists?.numbers.has(editor.draftKey)
    ? shortDraftTitle(title, series.title, number) : shortChapterTitle(title, series?.title ?? "", number);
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
            className="min-w-0 flex-1 justify-start gap-2 border-x-border px-2 hover:bg-muted @max-[360px]/chapterbar:gap-1 @max-[360px]/chapterbar:px-1 dark:hover:bg-muted" />}>
          <span className="truncate"><ChapterLabel number={number} title={name} /></span>
          <ChevronDown className="ml-auto size-3.5 text-muted-foreground" />
        </DropdownMenuTrigger>
        {open && (series ? <ChapterMenuContent anchor={menuAnchor} className="w-(--anchor-width) min-w-0 rounded-lg ring-inset"
          series={series} lists={navigation.lists} chapter={project?.chapter} draftsOnly={navigation.draftsOnly}
          projectId={project?._id} scheduled={!!project?.scheduledAt}
          draftKey={editor.draftKey} pageCount={pages.length} title={title}
          onChoose={navigation.choose} onCurrent={navigation.current} /> :
          <LocalChapterMenu anchor={menuAnchor} navigation={navigation} title={title} />)}
      </DropdownMenu>
      <IconButton size="icon-lg" label="Chapitre suivant" disabled={busy || next === undefined}
        onClick={() => next !== undefined && jump(next)}><ChevronRight /></IconButton>
    </div>
  );
}
