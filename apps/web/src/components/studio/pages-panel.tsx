import { Copy, Ellipsis, FilePlus2, LayoutGrid, Trash2 } from "lucide-react";
import { memo } from "react";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { useEventCallback } from "@/hooks/use-event-callback";
import { sequenceTemplates } from "@/lib/comic/webtoon";
import { layouts } from "@/lib/comic/model";
import type { ComicPage } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import type { PendingPages, ProposalReview } from "./agent/types";
import { PageListButton, type PageChange } from "./page-list-button";
import { PageOverview } from "./book/page-overview";
import { SidebarSection } from "./sidebar-section";
import { SortableList, SortableRow } from "./sortable-list";
import { IconButton, MoveMenuItems, StudioMenu } from "./studio-controls";
import { useStudioIds } from "./studio-ids";

type Props = {
  editor: ComicEditor;
  pageId: string;
  review?: ProposalReview;
  pendingPages?: PendingPages;
  onSelect: (id: string) => void;
  onClose: () => void;
};

export function PagesPanel({ editor, pageId, review, pendingPages, onSelect, onClose }: Props) {
  const ids = useStudioIds();
  const { pages, webtoon } = editor.comic;
  const selectPage = useEventCallback(onSelect);
  const duplicatePage = useEventCallback(editor.duplicatePage);
  const movePage = useEventCallback(editor.movePage);
  const removePage = useEventCallback(editor.removePage);
  const proposed = new Map(review?.pages.map((page) => [page.id, page]));
  const existing = new Set(pages.map(({ id }) => id));
  const newPages = [...(review?.pages.filter(({ id }) => !existing.has(id)) ?? []), ...(pendingPages?.added ?? [])];
  const showing = !!review?.visible;
  return (
    <SidebarSection
      title={webtoon ? "Séquences" : "Pages"}
      titleId={ids.pages}
      action={<PageOverview editor={editor} current={pageId} onSelect={onSelect} />}
      addLabel={webtoon ? "Ajouter une séquence" : "Ajouter une page"}
      addItems={
        <>
          <DropdownMenuItem
            onClick={() => {
              editor.addPage();
              onClose();
            }}
          >
            <FilePlus2 /> {webtoon ? "Séquence vierge" : "Page vierge"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {webtoon ? sequenceTemplates.map(({ id, name }) => (
            <DropdownMenuItem key={id} onClick={() => { editor.addSequence(id); onClose(); }}>
              <LayoutGrid /> {name}
            </DropdownMenuItem>
          )) : layouts.map(({ id, name }) => (
            <DropdownMenuItem
              key={id}
              onClick={() => {
                editor.addPage(id);
                onClose();
              }}
            >
              <LayoutGrid /> {name}
            </DropdownMenuItem>
          ))}
        </>
      }
    >
      <SortableList
        labelledBy={ids.pages}
        className="studio-scroll-area min-h-0 space-y-1.5 overflow-y-auto"
        items={pages}
        onMove={movePage}
      >
        {pages.map((page, index) => (
          <PageRow
            key={page.id}
            page={page}
            proposed={proposed.get(page.id)}
            pending={pendingPages?.modified.has(page.id)}
            current={page.id === pageId}
            webtoon={webtoon}
            pageCount={pages.length}
            protectedPage={editor.isPageProtected(page.id)}
            index={index}
            showing={showing}
            onSelect={selectPage}
            duplicatePage={duplicatePage}
            movePage={movePage}
            removePage={removePage}
          />
        ))}
        {newPages.map((page) => (
          <li key={page.id} className={cn("flex", pageRowClasses(page.id === pageId, "new"))}>
            <PageListButton page={page} current={page.id === pageId} change="new" onSelect={onSelect} />
          </li>
        ))}
      </SortableList>
    </SidebarSection>
  );
}

function pageRowClasses(current: boolean, change?: PageChange) {
  return cn(
    "rounded-[10px] border border-transparent pr-1.5 hover:bg-muted/70",
    current && "border-primary/18 bg-accent/65 hover:bg-accent/65",
    change === "modified" && "border-brand/30 bg-brand/5",
    change === "new" && "border-dashed border-brand/55 bg-brand/10",
    current && change && "bg-accent/65 ring-1 ring-brand/45 ring-inset",
  );
}

const PageRow = memo(function PageRow({
  page,
  proposed,
  pending,
  current,
  pageCount, webtoon,
  protectedPage,
  duplicatePage,
  movePage,
  removePage,
  index,
  showing,
  onSelect,
}: {
  page: ComicPage;
  proposed?: ComicPage;
  pending?: boolean;
  current: boolean;
  pageCount: number;
  webtoon?: boolean;
  protectedPage: boolean;
  index: number;
  showing: boolean;
  onSelect: Props["onSelect"];
} & Pick<ComicEditor, "duplicatePage" | "movePage" | "removePage">) {
  const change = proposed || pending ? "modified" : undefined;

  return (
    <SortableRow
      id={page.id}
      name={page.name}
      className={pageRowClasses(current, change)}
    >
      <PageListButton page={showing ? proposed ?? page : page} current={current} change={change} onSelect={onSelect} />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <IconButton label={`Actions · ${page.name}`} className="size-6">
              <Ellipsis />
            </IconButton>
          }
        />
        <StudioMenu align="end">
          <DropdownMenuItem onClick={() => duplicatePage(page)}>
            <Copy /> Dupliquer la {webtoon ? "séquence" : "page"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <MoveMenuItems
            index={index}
            count={pageCount}
            onMove={(step) => movePage(page.id, step)}
          />
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={pageCount <= 1 || protectedPage}
            variant="destructive"
            onClick={() => removePage(page.id)}
          >
            <Trash2 /> Supprimer la {webtoon ? "séquence" : "page"}
          </DropdownMenuItem>
        </StudioMenu>
      </DropdownMenu>
    </SortableRow>
  );
});
