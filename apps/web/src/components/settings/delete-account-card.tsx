import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { LoaderCircle, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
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
import { authClient } from "@/lib/auth-client";
import { settingsAction } from "./settings-card";

export default function DeleteAccountCard() {
  const navigate = useNavigate();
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
    <section
      aria-labelledby="profile-delete-title"
      className="settings-panel settings-framed-card settings-danger print-panel flex flex-wrap items-center justify-between gap-4 rounded-sm bg-card p-4 text-card-foreground sm:px-5"
    >
      <div className="space-y-1.5">
        <h2 id="profile-delete-title" className="comic-type print-title text-lg">Supprimer le compte</h2>
        <p className="text-sm leading-5 text-muted-foreground">Fermez définitivement votre compte Trame.</p>
      </div>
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
    </section>
  );
}
