import { Copy, Ellipsis, FilePlus2, LayoutGrid, Plus, Trash2 } from "lucide-react";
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
import { ComicSurface } from "./comic-surface";
import { SortableList, SortableRow } from "./sortable-list";
import { IconButton, MoveMenuItems, StudioMenu } from "./studio-controls";

type Props = { editor: ComicEditor; onSelect: (id: string) => void; onClose: () => void };

export function PagesPanel({ editor, onSelect, onClose }: Props) {
  return (
    <section
      aria-labelledby="pages-title"
      className="flex min-h-0 max-h-[70%] flex-col border-b px-3.5 py-[clamp(0.5rem,2svh,1rem)]"
    >
      <div className="mb-2.5 flex shrink-0 items-center justify-between pl-1">
        <h2 id="pages-title" className="text-[13px] font-semibold">
          Pages
        </h2>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <IconButton
                label="Ajouter une page"
                className="size-7 border border-border text-foreground"
              >
                <Plus className="size-3.5" />
              </IconButton>
            }
          />
          <StudioMenu align="end">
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
          </StudioMenu>
        </DropdownMenu>
      </div>
      <SortableList
        labelledBy="pages-title"
        className="studio-scroll-area min-h-0 space-y-1.5 overflow-y-auto"
        items={editor.comic.pages}
        onMove={editor.movePage}
      >
        {editor.comic.pages.map((page, index) => (
          <PageRow key={page.id} page={page} editor={editor} index={index} onSelect={onSelect} />
        ))}
      </SortableList>
    </section>
  );
}

function PageRow({
  page,
  editor,
  index,
  onSelect,
}: {
  page: ComicPage;
  editor: ComicEditor;
  index: number;
  onSelect: Props["onSelect"];
}) {
  const current = page.id === editor.page.id;
  const pageCount = editor.comic.pages.length;

  return (
    <SortableRow
      id={page.id}
      name={page.name}
      className={cn(
        "rounded-[10px] border border-transparent pr-1.5 hover:bg-muted/70",
        current && "border-primary/18 bg-accent/65 hover:bg-accent/65",
      )}
    >
      <button
        type="button"
        aria-current={current ? "page" : undefined}
        onClick={() => onSelect(page.id)}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-[9px] px-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex h-[54px] w-[41px] shrink-0 items-center justify-center">
          <ComicSurface
            page={page}
            previewWidth={92}
            className="max-h-full max-w-full border border-foreground/10 shadow-[0_1px_3px_#1c133c20]"
          />
        </span>
        <span className="min-w-0">
          <span className={cn("block truncate text-xs font-semibold", current && "text-primary")}>
            {page.name}
          </span>
          <span className="mt-1 block text-[11px] text-muted-foreground">
            {page.layers.length} {page.layers.length === 1 ? "calque" : "calques"}
          </span>
        </span>
      </button>
      <DropdownMenu>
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
