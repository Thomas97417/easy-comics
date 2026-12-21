import { Link } from "@tanstack/react-router";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { Bell, BellOff, BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { useChapterEmails } from "@/hooks/use-chapter-emails";
import { cn } from "@/lib/utils";

export function SeriesAlert({ seriesId, className }: { seriesId: Id<"series">; className?: string }) {
  const { preferences, disabled, change } = useChapterEmails(seriesId);
  const selected = !!preferences?.subscribed;
  const paused = preferences?.enabled === false || preferences?.verified === false;
  const Icon = paused ? BellOff : selected ? BellRing : Bell;
  const state = paused ? "en pause" : selected ? "activées" : "désactivées";
  const label = preferences ? `Alertes par e-mail de la série · ${state}` : "Alertes par e-mail de la série";
  return (
    <Popover>
      <PopoverTrigger
        aria-label={label} title={label}
        render={<Button type="button" variant="outline" size="icon" className={cn(
          "size-10 cursor-pointer rounded-md border-input bg-card hover:border-primary [&>svg]:size-[18px]",
          selected && !paused && "border-primary bg-accent text-primary hover:bg-accent",
          className,
        )} />}
      >
        <Icon aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="max-w-[calc(100vw-2rem)] gap-2 rounded-lg border p-4 shadow-lg ring-0">
        <PopoverTitle className="comic-type text-lg">Nouveaux chapitres</PopoverTitle>
        <label className="flex items-center justify-between gap-4 py-1 text-sm font-semibold">
          Me prévenir par e-mail
          <Switch aria-label="Me prévenir par e-mail" checked={selected} disabled={disabled || (paused && !selected)} onCheckedChange={change} />
        </label>
        <p className="text-[13px] leading-5 text-muted-foreground">
          {preferences?.enabled === false ? "Les alertes de toutes vos séries sont en pause. Réactivez-les dans vos paramètres."
            : preferences?.verified === false ? "Vérifiez votre adresse e-mail pour recevoir les alertes."
            : "Recevez un e-mail à chaque sortie d’un nouveau chapitre de cette série."}
        </p>
        <Link to="/settings" className="w-fit py-1 text-[13px] font-semibold text-primary hover:underline">
          Gérer toutes mes alertes
        </Link>
      </PopoverContent>
    </Popover>
  );
}
