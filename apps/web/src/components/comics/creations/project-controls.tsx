import { ListFilter, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { CreationFilters } from "@/lib/comic/creations";
import { cn } from "@/lib/utils";

const formats = { all: "Tous les formats", planches: "BD", webtoon: "Webtoon" };
const visibilities = { all: "Tous les projets", public: "En ligne", private: "Privés", scheduled: "Programmés" };

export type ProjectCounts = Record<"all" | "public" | "private", number>;

type Props = {
  filters: CreationFilters;
  onChange: (filters: CreationFilters) => void;
  counts?: ProjectCounts;
};

export function ProjectControls({ filters, onChange, counts }: Props) {
  const { visibility, format } = filters;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Filtrer les créations" title="Filtrer les créations"
        render={<Button type="button" size="icon-lg" variant="ghost" className={cn(
          "rounded-md text-muted-foreground pointer-coarse:size-10", (visibility || format) && "bg-accent text-accent-foreground",
        )} />}
      >
        <ListFilter aria-hidden="true" className="size-[18px]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 rounded-lg p-1 [&_[role=menuitemradio]]:cursor-pointer [&_[role=menuitemradio]]:rounded-md [&_[role=menuitemradio]]:text-[13px]">
        <DropdownMenuRadioGroup value={visibility ?? "all"} aria-label="Visibilité des projets"
          onValueChange={value => onChange({ format, visibility: value === "all" ? undefined : value })}>
          <DropdownMenuLabel>Visibilité</DropdownMenuLabel>
          {Object.entries(visibilities).map(([id, label]) => (
            <DropdownMenuRadioItem value={id} key={id} closeOnClick>
              {label}
              {!format && counts && (id === "all" || id === "public" || id === "private") &&
                <span className="ml-auto text-xs text-muted-foreground">{counts[id]}</span>}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={format ?? "all"} aria-label="Format de lecture"
          onValueChange={value => onChange({ visibility, format: value === "all" ? undefined : value })}>
          <DropdownMenuLabel>Format</DropdownMenuLabel>
          {Object.entries(formats).map(([id, label]) => (
            <DropdownMenuRadioItem value={id} key={id} closeOnClick>{label}</DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ActiveFilters({ filters: { format, visibility }, onChange }: Props) {
  if (!format && !visibility) return null;
  return (
    <Button variant="secondary" className="mb-4 gap-2 rounded-md" onClick={() => onChange({})}>
      {[format && formats[format], visibility && visibilities[visibility]].filter(Boolean).join(" · ")}
      <X aria-hidden="true" /><span className="sr-only">Effacer les filtres</span>
    </Button>
  );
}
