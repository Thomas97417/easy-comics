import { Copy, Ellipsis, FilePlus2, LayoutGrid, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { layouts } from "@/lib/comic/model";
import type { ComicPage } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import type { PendingPages, ProposalReview } from "./agent/types";
import { PageListButton, type PageChange } from "./page-list-button";
import { SidebarSection } from "./sidebar-section";
import { SortableList, SortableRow } from "./sortable-list";
import { IconButton, MoveMenuItems, StudioMenu } from "./studio-controls";

type Props = {
  editor: ComicEditor;
  pageId: string;
  review?: ProposalReview;
  pendingPages?: PendingPages;
  onSelect: (id: string) => void;
  onClose: () => void;
};

export function PagesPanel({ editor, pageId, review, pendingPages, onSelect, onClose }: Props) {
  const { pages } = editor.comic;
  const proposed = new Map(review?.pages.map((page) => [page.id, page]));
  const existing = new Set(pages.map(({ id }) => id));
  const newPages = [...(review?.pages.filter(({ id }) => !existing.has(id)) ?? []), ...(pendingPages?.added ?? [])];
  const readOnly = !!review?.visible;
  return (
    <SidebarSection
      title="Pages"
      titleId="pages-title"
      addLabel="Ajouter une page"
      addDisabled={readOnly}
      addItems={
        <>
          <DropdownMenuItem
            onClick={() => {
              editor.addPage();
              onClose();
            }}
          >
            <FilePlus2 /> Page vierge
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {layouts.map(({ id, name }) => (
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
        labelledBy="pages-title"
        className="studio-scroll-area min-h-0 space-y-1.5 overflow-y-auto"
        items={pages}
        disabled={readOnly}
        onMove={editor.movePage}
      >
        {pages.map((page, index) => (
          <PageRow
            key={page.id}
            page={page}
            proposed={proposed.get(page.id)}
            pending={pendingPages?.modified.has(page.id)}
            current={page.id === pageId}
            editor={editor}
            index={index}
            readOnly={readOnly}
            onSelect={onSelect}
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

function PageRow({
  page,
  proposed,
  pending,
  current,
  editor,
  index,
  readOnly,
  onSelect,
}: {
  page: ComicPage;
  proposed?: ComicPage;
  pending?: boolean;
  current: boolean;
  editor: ComicEditor;
  index: number;
  readOnly: boolean;
  onSelect: Props["onSelect"];
}) {
  const pageCount = editor.comic.pages.length;
  const change = proposed || pending ? "modified" : undefined;

  return (
    <SortableRow
      id={page.id}
      name={page.name}
      className={pageRowClasses(current, change)}
      disabled={readOnly}
    >
      <PageListButton page={readOnly ? proposed ?? page : page} current={current} change={change} onSelect={onSelect} />
      <DropdownMenu disabled={readOnly}>
        <DropdownMenuTrigger
          render={
            <IconButton label={`Actions · ${page.name}`} className="size-6">
              <Ellipsis />
            </IconButton>
          }
        />
        <StudioMenu align="end">
          <DropdownMenuItem onClick={() => editor.duplicatePage(page)}>
            <Copy /> Dupliquer la page
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <MoveMenuItems
            index={index}
            count={pageCount}
            onMove={(step) => editor.movePage(page.id, step)}
          />
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={pageCount <= 1}
            variant="destructive"
            onClick={() => editor.removePage(page.id)}
          >
            <Trash2 /> Supprimer la page
          </DropdownMenuItem>
        </StudioMenu>
      </DropdownMenu>
    </SortableRow>
  );
}
