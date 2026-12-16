import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { adaptWebtoon } from "@/lib/comic/adapt-webtoon";
import type { Comic } from "@/lib/comic/model";
import { draftStorageKey, writeDraft } from "@/lib/comic/storage";

const options = [
  ["ltr", "Cases de gauche à droite"],
  ["rtl", "Cases de droite à gauche"],
  ["whole", "Conserver les planches entières"],
] as const;

export function AdaptDialog({ comic, onClose }: { comic: Comic; onClose: () => void }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function copy(order: typeof options[number][0]) {
    setBusy(true);
    try {
      const draftKey = crypto.randomUUID();
      await writeDraft(draftStorageKey(draftKey), { draftKey, comic: adaptWebtoon(comic, order) });
      await navigate({ to: "/atelier", replace: true, search: { brouillon: draftKey, webtoon: true } });
      onClose();
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <DialogContent className="rounded-xl p-5">
      <DialogHeader>
        <DialogTitle>Adapter en webtoon</DialogTitle>
        <DialogDescription>
          Créez une copie modifiable. Trame sépare les cases espacées et garde les groupes ensemble.
          Les images aplaties restent entières. Vérifiez le rythme et l’ordre des séquences dans l’aperçu.
        </DialogDescription>
      </DialogHeader>
      {options.map(([order, label]) => (
        <Button type="button" key={order} disabled={busy} variant="outline" onClick={() => void copy(order)}>
          {label}
        </Button>
      ))}
      {error && <p role="alert" className="text-sm text-destructive">Impossible d’enregistrer la copie dans ce navigateur.</p>}
    </DialogContent>
  );
}
