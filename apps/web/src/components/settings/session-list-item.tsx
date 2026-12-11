import { Globe, LoaderCircle, LogOut, Monitor, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { settingsAction } from "./settings-card";

const browserNames = [
  ["edg", "Edge"],
  ["firefox", "Firefox"],
  ["opr", "Opera"],
  ["opera", "Opera"],
  ["chrome", "Chrome"],
  ["safari", "Safari"],
] as const;
const activityDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

type SessionListItemProps = {
  agent?: string | null;
  updatedAt: string | Date;
  current: boolean;
  revoking: boolean;
  disabled: boolean;
  onRevoke: () => void;
};

export function SessionListItem({ agent, updatedAt, current, revoking, disabled, onRevoke }: SessionListItemProps) {
  const userAgent = agent?.toLowerCase() ?? "";
  const browser = browserNames.find(([identifier]) => userAgent.includes(identifier))?.[1] ?? "Navigateur inconnu";
  const Device = !userAgent ? Globe : /mobile|android|iphone|ipad/.test(userAgent) ? Smartphone : Monitor;
  const lastActive = new Date(updatedAt);
  const actionIcon = revoking
    ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
    : <LogOut aria-hidden="true" className="size-4" />;

  return (
    <li className="flex min-w-0 items-center justify-between gap-2 rounded-xl border bg-background p-2.5 sm:gap-3 sm:px-3">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg border bg-muted text-accent-foreground">
          <Device aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm font-bold">{browser}</span>
            {current && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[0.68rem] font-semibold text-primary">Appareil actuel</span>}
          </div>
          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
            Dernière activité <time dateTime={lastActive.toISOString()}>{activityDate.format(lastActive)}</time>
          </p>
        </div>
      </div>
      {current ? (
        <AlertDialog>
          <AlertDialogTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="cursor-pointer rounded-lg text-muted-foreground hover:text-destructive"
                disabled={disabled}
                aria-label="Déconnecter cet appareil"
              />
            }
          >
            {actionIcon}
          </AlertDialogTrigger>
          <AlertDialogContent className="settings-panel w-[calc(100%-2rem)] bg-card">
            <AlertDialogHeader>
              <AlertDialogMedia className="text-accent-foreground"><LogOut aria-hidden="true" className="size-5" /></AlertDialogMedia>
              <AlertDialogTitle>Déconnecter cet appareil ?</AlertDialogTitle>
              <AlertDialogDescription>
                Cette session sera fermée et vous serez redirigé vers l’accueil.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className={settingsAction} disabled={revoking}>Annuler</AlertDialogCancel>
              <AlertDialogAction variant="destructive" className={settingsAction} disabled={revoking} onClick={onRevoke}>
                {revoking ? "Déconnexion…" : "Se déconnecter"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="cursor-pointer rounded-lg text-muted-foreground hover:text-destructive"
          disabled={disabled}
          aria-label={`Déconnecter la session ${browser}`}
          onClick={onRevoke}
        >
          {actionIcon}
        </Button>
      )}
    </li>
  );
}
