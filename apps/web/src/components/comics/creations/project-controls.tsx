import { DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import type { CreationFilters } from "@/lib/comic/creations";
import { ActiveFilters, CollectionFilters } from "../collection-filters";

const visibilities = { all: "Tous les projets", public: "En ligne", private: "Privés", scheduled: "Programmés" };
const sources = { all: "Tous les emplacements", device: "Sur cet appareil", account: "Sur mon compte" };

export type ProjectCounts = Record<"all" | "public" | "private", number>;

type Props = {
  filters: CreationFilters;
  onChange: (filters: CreationFilters) => void;
  counts?: ProjectCounts;
  guest?: boolean;
};

export function ProjectControls({ filters, onChange, counts, guest }: Props) {
  const { visibility, format, source } = filters;
  return (
    <CollectionFilters label="Filtrer les créations" active={!!visibility || !!source} format={format}
      onFormatChange={format => onChange({ ...filters, format })}>
      {!guest && <>
        <DropdownMenuRadioGroup value={source ?? "all"} aria-label="Emplacement des projets"
          onValueChange={value => onChange({ format, source: value === "all" ? undefined : value,
            visibility: value === "device" ? undefined : visibility })}>
          <DropdownMenuLabel>Emplacement</DropdownMenuLabel>
          {Object.entries(sources).map(([id, label]) => (
            <DropdownMenuRadioItem value={id} key={id} closeOnClick>{label}</DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {source !== "device" && <>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup value={visibility ?? "all"} aria-label="Visibilité des projets"
            onValueChange={value => onChange({ format, source, visibility: value === "all" ? undefined : value })}>
            <DropdownMenuLabel>Visibilité</DropdownMenuLabel>
            {Object.entries(visibilities).map(([id, label]) => (
              <DropdownMenuRadioItem value={id} key={id} closeOnClick>
                {label}
                {!format && !source && counts && (id === "all" || id === "public" || id === "private") &&
                  <span className="ml-auto text-xs text-muted-foreground">{counts[id]}</span>}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </>}
      </>}
    </CollectionFilters>
  );
}

export function ActiveProjectFilters({ filters: { format, visibility, source }, onChange }: Props) {
  const extra = [source && sources[source], visibility && visibilities[visibility]].filter(Boolean).join(" · ");
  return <ActiveFilters format={format} extra={extra} onClear={() => onChange({})} />;
}
