import { DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem } from "@/components/ui/dropdown-menu";
import type { CreationFilters } from "@/lib/comic/creations";
import { ActiveFilters, CollectionFilters } from "../collection-filters";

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
    <CollectionFilters label="Filtrer les créations" active={!!visibility} format={format}
      onFormatChange={format => onChange({ visibility, format })}>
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
    </CollectionFilters>
  );
}

export function ActiveProjectFilters({ filters: { format, visibility }, onChange }: Props) {
  return <ActiveFilters format={format} extra={visibility && visibilities[visibility]} onClear={() => onChange({})} />;
}
