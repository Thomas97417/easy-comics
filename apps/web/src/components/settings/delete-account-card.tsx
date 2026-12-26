import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { closureHeader, retainAll } from "@my-better-t-app/backend/account-closure";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useState } from "react";
import { LoaderCircle, Trash2, TriangleAlert } from "lucide-react";
import { removeProjectCache } from "@/lib/comic/storage";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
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

const choices = [
  ["projects", "Projets et versions", "Brouillons du compte, archives et corbeille. Les chapitres publiés se choisissent séparément."],
  ["publications", "Séries et publications", "Toutes les séries avec leurs notes et trames, et tous les chapitres, y compris ceux hors ligne, avec leurs discussions."],
  ["comments", "Mes commentaires", "Tous vos commentaires identifiables. Pour les anciens messages sans identifiant, contactez le support."],
] as const;

export default function DeleteAccountCard({ ownerId }: { ownerId: string }) {
  const [selected, setSelected] = useState(retainAll);
  const navigate = useNavigate();
  const subscription = useQuery(api.agent.keys.connection, {})?.billing?.subscription;
  const [deleting, setDeleting] = useState(false);

  async function deleteAccount() {
    setDeleting(true);
    try {
      const remove = choices.flatMap(([key]) => selected[key] ? [key] : []);
      const { error } = await authClient.deleteUser({
        fetchOptions: { headers: { [closureHeader]: remove.join(",") } },
      });
      if (error) {
        toast.error(error.message || "Impossible de supprimer le compte.");
        return;
      }
      if (selected.projects) await removeProjectCache({ ownerId }).catch(() => toast.error("Cache local inaccessible."));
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
        <AlertDialog onOpenChange={open => { if (open) setSelected(retainAll); }}>
          <AlertDialogTrigger render={<Button type="button" variant="destructive" className={settingsAction} />}>
            <Trash2 aria-hidden="true" className="size-4" />
            Supprimer le compte
          </AlertDialogTrigger>
          <AlertDialogContent className="settings-panel settings-danger max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto bg-card">
            <AlertDialogHeader>
              <AlertDialogMedia className="bg-destructive/10 text-destructive">
                <TriangleAlert aria-hidden="true" className="size-5" />
              </AlertDialogMedia>
              <AlertDialogTitle>Supprimer votre compte ?</AlertDialogTitle>
              <AlertDialogDescription>
                La fermeture est définitive. Vous perdrez l’accès à vos projets. Les contenus non cochés seront conservés et les publications en ligne resteront publiques.
                {subscription && !subscription.canceling && (
                  <> Elle ne met pas fin à la facturation. Pensez à{" "}
                    <Link to="/settings" search={{ section: "subscription" }} className="font-semibold underline">
                      résilier votre abonnement sur Polar
                    </Link> avant de fermer votre compte.
                  </>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <fieldset disabled={deleting} className="space-y-3 text-sm">
              <legend className="mb-2 font-bold">Supprimer également</legend>
              {choices.map(([key, label, detail]) => (
                <label key={key} className="flex cursor-pointer items-start gap-3">
                  <Checkbox className="mt-1" checked={selected[key]} onCheckedChange={value =>
                    setSelected(previous => ({ ...previous, [key]: value }))} />
                  <span><b className="block">{label}</b><span className="text-xs text-muted-foreground">{detail}</span></span>
                </label>
              ))}
              <p className="text-xs text-muted-foreground">Les sorties programmées seront annulées. Les conversations avec l’assistant seront supprimées. Les brouillons locaux restent sur cet appareil. Exportez vos projets en .comic avant de continuer.</p>
            </fieldset>
            <AlertDialogFooter>
              <AlertDialogCancel className={settingsAction} disabled={deleting}>Annuler</AlertDialogCancel>
              <Button type="button"
                variant="destructive"
                className={settingsAction}
                disabled={deleting}
                onClick={() => void deleteAccount()}
              >
                {deleting && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
                {deleting ? "Suppression…" : "Supprimer le compte"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SettingsRow>
    </SettingsPanel>
  );
}
