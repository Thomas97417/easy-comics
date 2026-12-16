import { Button } from "@/components/ui/button";
import type { FormatFilter } from "@/lib/comic/series-sort";
import { LayoutToggle, type CollectionLayout } from "../layout-toggle";
import { ReadingFormatMenu } from "../reading-format-menu";

const visibilities = [
  { id: "all", label: "Tous" },
  { id: "public", label: "Publics" },
  { id: "private", label: "Privés" },
] as const;

export type ProjectVisibility = (typeof visibilities)[number]["id"];

export function ProjectControls({ format, onFormatChange, visibility, onVisibilityChange, layout, onLayoutChange }: {
  format?: FormatFilter;
  onFormatChange: (format?: FormatFilter) => void;
  visibility: ProjectVisibility;
  onVisibilityChange: (value: ProjectVisibility) => void;
  layout?: CollectionLayout;
  onLayoutChange: (value: CollectionLayout) => void;
}) {
  return (
    <>
      <div className="order-last flex w-full flex-wrap items-center justify-between gap-2 @min-[45rem]/projects:order-none @min-[45rem]/projects:ml-3 @min-[45rem]/projects:flex-1">
        <div role="group" aria-label="Visibilité des projets" className="flex gap-4 @sm/projects:gap-6">
          {visibilities.map(({ id, label }) => (
            <Button
              key={id} type="button" variant="ghost" aria-pressed={visibility === id}
              onClick={() => onVisibilityChange(id)}
              className="h-10 border-0 border-b-2 px-0 text-[13px] font-semibold text-muted-foreground hover:bg-transparent aria-pressed:border-brand aria-pressed:text-foreground @sm/projects:text-sm dark:hover:bg-transparent"
            >
              {label}
            </Button>
          ))}
        </div>
        <div>
          <ReadingFormatMenu format={format} onChange={onFormatChange} compact />
        </div>
      </div>
      {layout && (
        <div className="ml-auto rounded-lg border bg-card p-1">
          <LayoutToggle label="Affichage des projets" value={layout} onChange={onLayoutChange} />
        </div>
      )}
    </>
  );
}
