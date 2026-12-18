import { MessageSquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AnnotateButton({ onClick, disabled, active }: {
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  const studio = active !== undefined;
  return (
    <Button
      type="button" variant="outline" disabled={disabled} onClick={onClick}
      aria-pressed={active} data-annotation-toggle={studio || undefined}
      aria-label="Annoter avec l’IA" title={active ? "Quitter le mode annotation (Échap)" : "Annoter avec l’IA"}
      className={cn(
        "shrink-0 rounded-lg border-primary/30 bg-accent/70 text-accent-foreground hover:bg-accent dark:border-primary/30 dark:hover:bg-accent",
        studio && "h-9 cursor-pointer px-2 font-semibold aria-pressed:ring-2 aria-pressed:ring-brand sm:px-3 pointer-coarse:h-11",
      )}
    >
      <MessageSquarePlus aria-hidden="true" />
      <span className={studio ? "hidden md:inline" : undefined}>
        Annoter<span className={studio ? "hidden lg:inline" : "hidden sm:inline"}> avec l’IA</span>
      </span>
    </Button>
  );
}
