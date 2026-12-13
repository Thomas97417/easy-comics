import { Globe, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LayoutToggle, type CollectionLayout } from "../layout-toggle";

const visibilities = [
  { id: "all", label: "Tous", icon: null },
  { id: "public", label: "Publics", icon: Globe },
  { id: "private", label: "Privés", icon: LockKeyhole },
] as const;

export type ProjectVisibility = (typeof visibilities)[number]["id"];

export function ProjectControls({ visibility, onVisibilityChange, layout, onLayoutChange }: {
  visibility: ProjectVisibility;
  onVisibilityChange: (value: ProjectVisibility) => void;
  layout?: CollectionLayout;
  onLayoutChange: (value: CollectionLayout) => void;
}) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-2 @min-[38rem]/projects:ml-3 @min-[38rem]/projects:flex-1">
      <div role="group" aria-label="Visibilité des projets" className="flex gap-4 @sm/projects:gap-6">
        {visibilities.map(({ id, label, icon: Icon }) => (
          <Button
            key={id} type="button" variant="ghost" aria-pressed={visibility === id}
            onClick={() => onVisibilityChange(id)}
            className="h-10 gap-1.5 border-0 border-b-2 px-0 text-[13px] font-semibold text-muted-foreground hover:bg-transparent aria-pressed:border-brand aria-pressed:text-foreground @sm/projects:text-sm dark:hover:bg-transparent"
          >
            {Icon && <Icon aria-hidden="true" className="hidden size-4 @min-[21rem]/projects:block" />}
            {label}
          </Button>
        ))}
      </div>
      {layout && <LayoutToggle label="Affichage des projets" value={layout} onChange={onLayoutChange} />}
    </div>
  );
}
