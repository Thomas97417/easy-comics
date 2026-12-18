import { LayoutGrid, List } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const layouts = [
  { id: "grid", icon: LayoutGrid, label: "Afficher en grille" },
  { id: "list", icon: List, label: "Afficher en liste" },
] as const;

export type CollectionLayout = (typeof layouts)[number]["id"];

export function LayoutToggle({ value, label, onChange, segmented }: {
  segmented?: boolean;
  value: CollectionLayout;
  label: string;
  onChange: (layout: CollectionLayout) => void;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex shrink-0 gap-1", segmented && "gap-0.5 rounded-lg bg-muted p-0.5")}>
      {(segmented ? [...layouts].reverse() : layouts).map(({ id, icon: Icon, label }) => (
        <Button
          key={id}
          type="button" variant={value === id ? "secondary" : "ghost"} size="icon"
          title={label} aria-label={label} aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            "size-9 rounded-md", value !== id && "text-muted-foreground",
            segmented && "size-8 pointer-coarse:size-10",
            segmented && value === id && "border-border bg-card text-foreground shadow-sm hover:bg-card",
          )}
        >
          <Icon className="size-[17px]" aria-hidden="true" />
        </Button>
      ))}
    </div>
  );
}
