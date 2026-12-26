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
        studio && "size-8 cursor-pointer border-transparent bg-transparent p-0 text-muted-foreground hover:text-primary aria-pressed:bg-accent aria-pressed:text-primary dark:border-transparent pointer-coarse:size-10",
      )}
    >
      <MessageSquarePlus aria-hidden="true" />
      {!studio && <span>Annoter<span className="hidden sm:inline"> avec l’IA</span></span>}
    </Button>
  );
}
