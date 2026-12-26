import { ListFilter, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { FormatFilter } from "@/lib/comic/series-sort";
import { cn } from "@/lib/utils";

const formats = { all: "Tous les formats", planches: "BD", webtoon: "Webtoon" };

export function CollectionFilters({ label, format, onFormatChange, active, children }: {
  label: string;
  format?: FormatFilter;
  onFormatChange: (format?: FormatFilter) => void;
  active?: boolean;
  children?: ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={label} title={label}
        render={<Button type="button" size="icon-lg" variant="ghost" className={cn(
          "rounded-md text-muted-foreground pointer-coarse:size-10", (active || format) && "bg-accent text-accent-foreground",
        )} />}
      >
        <ListFilter aria-hidden="true" className="size-[18px]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 rounded-lg p-1 [&_[role=menuitemradio]]:cursor-pointer [&_[role=menuitemradio]]:rounded-md [&_[role=menuitemradio]]:text-[13px]">
        {children}
        {children && <DropdownMenuSeparator />}
        <DropdownMenuRadioGroup value={format ?? "all"} aria-label="Format de lecture"
          onValueChange={value => onFormatChange(value === "all" ? undefined : value)}>
          <DropdownMenuLabel>Format</DropdownMenuLabel>
          {Object.entries(formats).map(([id, label]) => (
            <DropdownMenuRadioItem value={id} key={id} closeOnClick>{label}</DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ActiveFilters({ format, extra, onClear }: { format?: FormatFilter; extra?: string; onClear: () => void }) {
  if (!format && !extra) return null;
  return (
    <Button variant="secondary" className="mb-4 gap-2 rounded-md" onClick={onClear}>
      {[format && formats[format], extra].filter(Boolean).join(" · ")}
      <X aria-hidden="true" /><span className="sr-only">Effacer les filtres</span>
    </Button>
  );
}
