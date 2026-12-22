import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { Bell, BellOff, BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useChapterEmails, type ChapterEmailPreferences } from "@/hooks/use-chapter-emails";
import { cn } from "@/lib/utils";

type Props = {
  seriesId: Id<"series">;
  className?: string;
  seriesTitle?: string;
  preferences?: ChapterEmailPreferences;
};

export function SeriesAlert({ seriesId, className, seriesTitle, preferences: known }: Props) {
  const { preferences, disabled, change } = useChapterEmails(seriesId, known);
  const selected = !!preferences?.subscribed;
  const paused = preferences?.enabled === false || preferences?.verified === false;
  const Icon = selected ? (paused ? BellOff : BellRing) : Bell;
  const name = seriesTitle ? `Alertes par e-mail pour ${seriesTitle}` : "Alertes par e-mail de la série";
  const label = paused ? `${name} · en pause` : name;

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
