import { Bell } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useChapterEmails } from "@/hooks/use-chapter-emails";
import { SettingsRow } from "./settings-card";

export function ChapterEmails() {
  const { preferences, disabled, change } = useChapterEmails();
  return (
    <SettingsRow
      title="Alertes par e-mail"
      description="Activez la cloche sur les séries que vous suivez pour recevoir leurs nouveaux chapitres."
    >
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-md border bg-background px-3 text-sm font-semibold">
        <span className="inline-flex items-center gap-2">
          <Bell className="size-4 shrink-0 text-primary" aria-hidden="true" />
          Autoriser les alertes de chapitre
        </span>
        <Switch aria-label="Autoriser les alertes de chapitre" checked={preferences?.enabled ?? false} disabled={disabled} onCheckedChange={change} />
      </label>
      <p className="mt-2 text-[13px] leading-5 text-muted-foreground" role="status">
        {preferences?.enabled === false
          ? "Alertes en pause. Vos choix par série sont conservés."
          : "Seules les séries dont la cloche est activée peuvent vous envoyer un e-mail."}
      </p>
    </SettingsRow>
  );
}
