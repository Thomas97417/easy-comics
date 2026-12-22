import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { Bell, BellOff, BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useChapterEmails } from "@/hooks/use-chapter-emails";
import { cn } from "@/lib/utils";

export function SeriesAlert({ seriesId, className }: { seriesId: Id<"series">; className?: string }) {
  const { preferences, disabled, change } = useChapterEmails(seriesId);
  const selected = !!preferences?.subscribed;
  const paused = preferences?.enabled === false || preferences?.verified === false;
  const Icon = paused ? BellOff : selected ? BellRing : Bell;
  const label = paused ? "Alertes par e-mail de la série · en pause" : "Alertes par e-mail de la série";

  return (
    <Button
      type="button" variant="outline" size="icon"
      aria-label={label} title={label} aria-pressed={selected}
      disabled={disabled || (paused && !selected)}
      onClick={() => change(!selected)}
      className={cn(
        "size-10 cursor-pointer rounded-md border-input bg-card hover:border-primary [&>svg]:size-[18px]",
        selected && !paused && "border-primary bg-accent text-primary hover:bg-accent hover:text-primary",
        className,
      )}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}
