import { LayoutGrid, List, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const visibilities = [
  { id: "all", label: "Tous" },
  { id: "public", label: "Publics" },
  { id: "private", label: "Privés" },
] as const;

const layouts = [
  { id: "grid", icon: LayoutGrid, label: "Afficher en grille" },
  { id: "list", icon: List, label: "Afficher en liste" },
] as const;

export type ProjectVisibility = (typeof visibilities)[number]["id"];
export type ProjectLayout = (typeof layouts)[number]["id"];

function ProjectOptions<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly { id: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 divide-x-2 divide-(--site-ink) overflow-hidden rounded-md border-2 border-(--site-ink) bg-card shadow-[2px_2px_var(--site-shadow)] last:ml-auto">
      {options.map(({ id, icon: Icon, label }) => (
        <Button
          key={id} type="button" variant={value === id ? "default" : "ghost"} size={Icon ? "icon" : "default"}
          title={Icon ? label : undefined} aria-label={label} aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            "h-9 cursor-pointer border-0 transition-colors focus-visible:-outline-offset-4 focus-visible:outline-2 focus-visible:outline-current",
            Icon ? "w-9 sm:w-10" : "px-2 font-bold sm:px-3 sm:text-sm",
            value === id && "bg-(--site-yellow) text-(--site-ink)",
          )}
        >
          {Icon ? <Icon className="size-[17px]" aria-hidden="true" /> : label}
        </Button>
      ))}
    </div>
  );
}

export function ProjectControls({ visibility, onVisibilityChange, layout, onLayoutChange }: {
  visibility: ProjectVisibility;
  onVisibilityChange: (value: ProjectVisibility) => void;
  layout?: ProjectLayout;
  onLayoutChange: (value: ProjectLayout) => void;
}) {
  return (
    <div className="flex w-full flex-wrap items-center gap-2 @min-[38rem]/projects:w-auto sm:gap-3">
      {layout && <ProjectOptions label="Affichage des projets" options={layouts} value={layout} onChange={onLayoutChange} />}
      <ProjectOptions label="Visibilité des projets" options={visibilities} value={visibility} onChange={onVisibilityChange} />
    </div>
  );
}
