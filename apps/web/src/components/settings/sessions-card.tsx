import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { LoaderCircle, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { SessionListItem } from "./session-list-item";
import { SettingsPanel, settingsAction } from "./settings-card";

const sessionsQueryKey = ["sessions"];

export default function SessionsCard() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: currentSession } = authClient.useSession();
  const currentSessionId = currentSession?.session.id;
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const { data: sessions, isPending, isError, refetch } = useQuery({
    queryKey: sessionsQueryKey,
    queryFn: async () => {
      const { data, error } = await authClient.listSessions();
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
  const busy = revokingId !== null || revokingOthers;
  const hasOtherSessions = sessions?.some((session) => session.id !== currentSessionId);

  async function revokeSession(id: string, token: string) {
    setRevokingId(id);
    try {
      const { error } = await authClient.revokeSession({ token });
      if (error) {
        toast.error(error.message || "Impossible de fermer la session.");
        return;
      }
      if (id === currentSessionId) {
        await navigate({ to: "/", replace: true, reloadDocument: true });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: sessionsQueryKey });
      toast.success("Session fermée.");
    } catch {
      toast.error("Impossible de fermer la session. Réessayez.");
    } finally {
      setRevokingId(null);
    }
  }

  async function revokeOtherSessions() {
    setRevokingOthers(true);
    try {
      const { error } = await authClient.revokeOtherSessions();
      if (error) {
        toast.error(error.message || "Impossible de fermer les autres sessions.");
        return;
      }
      await queryClient.invalidateQueries({ queryKey: sessionsQueryKey });
      toast.success("Les autres appareils ont été déconnectés.");
    } catch {
      toast.error("Impossible de fermer les autres sessions. Réessayez.");
    } finally {
      setRevokingOthers(false);
    }
  }

  return (
    <SettingsPanel className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-extrabold tracking-tight">Sessions actives</h2>
          <p className="text-sm leading-5 text-muted-foreground">Appareils ayant accès à votre compte.</p>
        </div>
        <Button
          type="button"
          variant="destructive"
          disabled={!currentSessionId || !hasOtherSessions || busy}
          onClick={() => void revokeOtherSessions()}
          className={cn(settingsAction, "max-w-full whitespace-normal")}
        >
          {revokingOthers ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <LogOut aria-hidden="true" className="size-4" />}
          {revokingOthers ? "Déconnexion…" : "Déconnecter les autres appareils"}
        </Button>
      </div>

      {isPending ? (
        <div className="space-y-2" role="status">
          <span className="sr-only">Chargement des sessions…</span>
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : isError ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <p role="status">Impossible de charger les sessions.</p>
          <Button type="button" variant="outline" className={settingsAction} onClick={() => void refetch()}>
            Réessayer
          </Button>
        </div>
      ) : sessions?.length ? (
        <ul className="space-y-2">
          {sessions.map((session) => (
            <SessionListItem
              key={session.id}
              agent={session.userAgent}
              updatedAt={session.updatedAt}
              current={session.id === currentSessionId}
              revoking={revokingId === session.id}
              disabled={!currentSessionId || busy}
              onRevoke={() => void revokeSession(session.id, session.token)}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Aucune session active.</p>
      )}
    </SettingsPanel>
  );
}
