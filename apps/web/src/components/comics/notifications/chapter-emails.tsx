import { Mail } from "lucide-react";
import { ComicLoading } from "@/components/comics/comic-layout";
import { Switch } from "@/components/ui/switch";
import { useChapterEmails } from "@/hooks/use-chapter-emails";
import { FollowedSeries } from "./followed-series";

export function ChapterEmails() {
  const { preferences, disabled, change } = useChapterEmails();
  if (!preferences) return <ComicLoading label="Chargement des alertes…" />;
  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="print-panel rounded-lg border bg-card">
        <label className="flex cursor-pointer items-center gap-3 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
          <Mail className="size-5 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1 space-y-1">
            <span className="comic-type print-title block text-xl">Alertes par e-mail</span>
            <span className="block text-sm leading-5 text-muted-foreground" role="status">
              {!preferences.enabled ? "Alertes en pause. Vos choix par série sont conservés."
                : !preferences.verified ? "Vérifiez votre adresse e-mail pour activer les alertes."
                : "Activez la cloche d’une série pour recevoir un e-mail à chaque nouveau chapitre."}
            </span>
          </span>
          <Switch aria-label="Autoriser les alertes de chapitre" checked={preferences.enabled} disabled={disabled} onCheckedChange={change} />
        </label>
      </div>
      <FollowedSeries preferences={preferences} />
    </div>
  );
}
