import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function CloseProject({ title, onClose, onCancel }: {
  title: string; onClose: () => void; onCancel: () => void;
}) {
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open) onCancel(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Fermer cet onglet ?</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            La sauvegarde locale de « {title} » a échoué. Si vous fermez cet onglet,
            les modifications non enregistrées seront perdues.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-lg">Annuler</AlertDialogCancel>
          <AlertDialogAction variant="destructive" className="rounded-lg" onClick={onClose}>
            Fermer quand même
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
