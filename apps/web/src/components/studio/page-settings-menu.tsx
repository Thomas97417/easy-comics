import { ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { cn } from "@/lib/utils";
import { PageProperties } from "./page-properties";

export function PageSettingsMenu({ editor }: { editor: ComicEditor }) {
  const { page, comic } = editor;
  const label = comic.webtoon ? "Réglages de la séquence" : "Réglages de la page";
  return (
    <Popover>
      <PopoverTrigger
        title={label}
        aria-label={label}
        render={<Button type="button" variant="outline"
          className="h-8 cursor-pointer gap-1.5 rounded-[7px] bg-background/80 px-2 text-xs font-medium text-muted-foreground tabular-nums data-popup-open:bg-accent data-popup-open:text-foreground" />}
      >
        <span aria-hidden="true" className="size-3 rounded-[3px] border border-foreground/25" style={{ backgroundColor: page.background }} />
        <span className={cn("@max-[360px]:hidden", editor.panel?.group && "@min-[540px]:@max-[665px]:hidden")}>
          {page.width} × {page.height} px
        </span>
        <ChevronDown aria-hidden="true" className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} initialFocus={false}
        className="w-80 max-w-[calc(100vw-1.5rem)] gap-0 overflow-hidden rounded-xl border p-0 shadow-xl ring-0">
        <div className="flex items-center justify-between px-4 py-2">
          <PopoverTitle>{label}</PopoverTitle>
          <PopoverClose aria-label="Fermer les réglages" render={<Button variant="ghost" size="icon-sm" />}>
            <X aria-hidden="true" />
          </PopoverClose>
        </div>
        <div className="studio-scroll-area max-h-[calc(var(--available-height)-3.5rem)] overflow-y-auto overscroll-contain [&>section:last-child]:border-0">
          <PageProperties editor={editor} compact />
        </div>
      </PopoverContent>
    </Popover>
  );
}
