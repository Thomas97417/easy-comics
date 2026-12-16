import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useState } from "react";
import { LoaderCircle, Trash2, TriangleAlert } from "lucide-react";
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
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { SettingsPanel, SettingsRow, settingsAction } from "./settings-card";

export default function DeleteAccountCard() {
  const navigate = useNavigate();
  const subscription = useQuery(api.agent.keys.connection, {})?.billing?.subscription;
  const [deleting, setDeleting] = useState(false);

  async function deleteAccount() {
    setDeleting(true);
    try {
      const { error } = await authClient.deleteUser();
      if (error) {
        toast.error(error.message || "Impossible de supprimer le compte.");
        return;
      }
      await navigate({ to: "/", replace: true, reloadDocument: true });
    } catch {
      toast.error("Impossible de supprimer le compte. Réessayez.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <SettingsPanel className="settings-framed-card settings-danger print-panel rounded-sm">
      <SettingsRow title="Supprimer le compte" description="Fermez définitivement votre compte Trame.">
        <AlertDialog>
          <AlertDialogTrigger render={<Button type="button" variant="destructive" className={settingsAction} />}>
            <Trash2 aria-hidden="true" className="size-4" />
            Supprimer le compte
          </AlertDialogTrigger>
          <AlertDialogContent className="settings-panel settings-danger w-[calc(100%-2rem)] bg-card">
            <AlertDialogHeader>
              <AlertDialogMedia className="bg-destructive/10 text-destructive">
                <TriangleAlert aria-hidden="true" className="size-5" />
              </AlertDialogMedia>
              <AlertDialogTitle>Supprimer votre compte ?</AlertDialogTitle>
              <AlertDialogDescription>
                La suppression de votre compte Trame est définitive.
                {subscription && !subscription.canceling && (
                  <> Elle ne met pas fin à la facturation. Pensez à{" "}
                    <Link to="/settings" search={{ section: "subscription" }} className="font-semibold underline">
                      résilier votre abonnement sur Polar
                    </Link> avant de fermer votre compte.
                  </>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className={settingsAction} disabled={deleting}>Annuler</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                className={settingsAction}
                disabled={deleting}
                onClick={() => void deleteAccount()}
              >
                {deleting && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
                {deleting ? "Suppression…" : "Supprimer le compte"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SettingsRow>
    </SettingsPanel>
  );
}
