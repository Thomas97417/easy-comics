import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TabsTrigger } from "@/components/ui/tabs";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { ChapterMenuContent } from "../projects/studio-chapter-menu";
import { IconButton } from "../studio-controls";
import { useStory } from "./story-studio";
import type { useChapterNavigation } from "./use-chapter-navigation";

type Props = {
  editor: ComicEditor;
  navigation: NonNullable<ReturnType<typeof useChapterNavigation>>;
};

export function ChapterNavigation({ editor, navigation }: Props) {
  const { series, project, lists, number, open, setOpen, jump, busy, previous, next } = navigation;
  const { title, pages } = editor.comic;
  const { view } = useStory();
  const label = `Chapitre ${number} · ${title}` +
    (project?.chapter ? "" : project?.scheduledAt ? " · Programmé" : " · Brouillon");
  return (
    <>
      <IconButton size="icon-sm" label="Chapitre précédent" disabled={busy || previous === undefined}
        onClick={() => previous !== undefined && jump(previous)}><ChevronLeft /></IconButton>
      <TabsTrigger value="chapter" aria-label="Chapitre" aria-description={label} title={label}
        onClick={() => { if (view === "chapter" && !busy) setOpen(true); }}
        className="peer min-w-0 flex-none cursor-pointer gap-1 rounded-l-md border-r-0 pl-2 font-semibold @max-[640px]/script:px-1 @min-[1024px]/script:w-55 @min-[1280px]/script:w-64">
        <span className="@min-[640px]/script:hidden">Ch. {number}</span>
        <span className="hidden @min-[640px]/script:inline">Chapitre {number}</span>
        <span className="hidden truncate font-medium @min-[1024px]/script:inline">· {title}</span>
      </TabsTrigger>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger aria-label="Choisir un chapitre" title={"Choisir un chapitre · " + label}
          disabled={busy} render={<Button size="icon-sm" variant="ghost"
            className="h-[calc(100%-1px)] cursor-pointer rounded-r-md border-l-0 text-foreground/75 hover:bg-background peer-data-active:bg-background dark:peer-data-active:border-input dark:peer-data-active:bg-input/30" />}>
          <ChevronDown />
        </DropdownMenuTrigger>
        {open && <ChapterMenuContent series={series} lists={lists} chapter={project?.chapter} draftsOnly={navigation.draftsOnly}
          projectId={project?._id} scheduled={!!project?.scheduledAt}
          draftKey={editor.draftKey} pageCount={pages.length} title={title}
          onChoose={navigation.choose} onCurrent={navigation.current} />}
      </DropdownMenu>
      <IconButton size="icon-sm" label="Chapitre suivant" disabled={busy || next === undefined}
        onClick={() => next !== undefined && jump(next)}><ChevronRight /></IconButton>
    </>
  );
}
