import { Archive, ArchiveRestore, ArrowLeft, Copy, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { duplicateDraft, moveDraft, type LocalMove } from "@/lib/comic/draft-folders";
import { listLocalDrafts, watchDraftWrites, type DraftSummary, type LocalFolder } from "@/lib/comic/storage";
import { findTab, type ProjectTab } from "./project-tab";

const folders = [[undefined, "Actifs"], ["archive", "Archives"], ["trash", "Corbeille"]] as const;
const messages = {
  archive: "Brouillon archivé.", restore: "Brouillon restauré.", trash: "Brouillon placé dans la corbeille.",
  purge: "Brouillon supprimé.", duplicate: "Copie enregistrée sur cet appareil.",
};

export function LocalDraftManager({ tabs, onBack }: { tabs: ProjectTab[]; onBack: () => void }) {
  const [folder, setFolder] = useState<LocalFolder>();
  const [items, setItems] = useState<DraftSummary[]>();
  const [confirm, setConfirm] = useState<DraftSummary>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let revision = 0;
    function refresh() {
      const current = ++revision;
      void listLocalDrafts(undefined, folder).then(rows => {
        if (current === revision) { setItems(rows); setError(false); }
      }, () => { if (current === revision) setError(true); });
    }
    refresh();
    const unsubscribe = watchDraftWrites(refresh);
    return () => { revision++; unsubscribe(); };
  }, [folder]);

  async function apply(item: DraftSummary, operation: LocalMove | "duplicate") {
    if (busy) return;
    setBusy(true);
    try {
      if (operation === "duplicate") await duplicateDraft(item);
      else await moveDraft(item, folder, operation);
      toast.success(messages[operation]);
    } catch {
      toast.error("Action impossible", "Vérifiez la dernière sauvegarde et l’espace disponible, puis réessayez.");
    } finally {
      setConfirm(undefined);
      setBusy(false);
    }
  }

  return (
    <DialogContent className="flex max-h-[85dvh] min-h-[min(25rem,85dvh)] flex-col gap-3 p-4">
      <DialogHeader>
        <DialogTitle className="pr-7 text-base">Brouillons sur cet appareil</DialogTitle>
        <DialogDescription>Les projets du compte se gèrent dans « Mes créations ».</DialogDescription>
      </DialogHeader>
      <div role="group" aria-label="Dossier local" className="flex gap-1">
        {folders.map(([value, label]) => (
          <Button key={label} size="sm" variant={folder === value ? "secondary" : "ghost"}
            disabled={busy} aria-pressed={value === folder} onClick={() => {
              if (folder === value) return;
              setConfirm(undefined);
              setItems(undefined);
              setFolder(value);
            }}>{label}</Button>
        ))}
      </div>
      <div className="studio-scroll-area flex-1 divide-y overflow-y-auto border-y">
        {error ? <p role="alert">Brouillons indisponibles.</p> : !items?.length ? (
          <p role="status" className="py-8 text-center text-sm text-muted-foreground">{items ? "Dossier vide." : "Chargement…"}</p>
        ) : items.map(item => {
          const open = !folder && !!findTab(tabs, { brouillon: item.draftId });
          return <div key={item.draftId ?? "current"} className="space-y-1 py-3 text-sm">
            <p className="font-medium wrap-anywhere">{item.title}</p>
            {open && <p className="text-xs text-muted-foreground">Fermez l’onglet du brouillon pour le déplacer.</p>}
            <div className="flex flex-wrap gap-1">
              {confirm === item ? <>
                <p className="w-full">Effacer ce brouillon et ses calques définitivement ?</p>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(undefined)}>Annuler</Button>
                <Button size="sm" variant="destructive" disabled={busy} onClick={() => void apply(item, "purge")}>Confirmer la suppression</Button>
              </> : <>
                {!folder && <Button size="sm" variant="outline" disabled={busy} onClick={() => void apply(item, "duplicate")}><Copy />Dupliquer</Button>}
                {folder ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void apply(item, "restore")}><ArchiveRestore />Restaurer</Button>
                  : <Button size="sm" variant="ghost" disabled={busy || open} onClick={() => void apply(item, "archive")}><Archive />Archiver</Button>}
                <Button size="sm" className="text-destructive" variant="ghost" disabled={busy || open}
                  onClick={() => folder === "trash" ? setConfirm(item) : void apply(item, "trash")}>
                  <Trash2 />{folder === "trash" ? "Supprimer définitivement" : "Corbeille"}
                </Button>
              </>}
            </div>
          </div>;
        })}
      </div>
      <Button size="sm" variant="ghost" className="self-start" onClick={onBack}><ArrowLeft />Revenir aux projets</Button>
    </DialogContent>
  );
}
