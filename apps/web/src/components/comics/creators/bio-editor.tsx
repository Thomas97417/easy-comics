import { maxCreatorBioLength } from "@my-better-t-app/backend/comic-file";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { PencilLine } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { comicActionMessage } from "@/lib/comic/cloud";
import { ComicDialogContent } from "../comic-dialog";
import { comicButton } from "../comic-layout";

export function BioEditor({ bio = "" }: { bio?: string }) {
  const id = useId();
  const update = useMutation(api.comicCreators.updateBio);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(bio);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const label = bio ? "Modifier ma bio" : "Ajouter ma bio";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await update({ bio: value });
      setOpen(false);
    } catch (failure) {
      setError(comicActionMessage(failure, "Impossible d’enregistrer votre bio. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (busy) return;
      if (next) {
        setValue(bio);
        setError(undefined);
      }
      setOpen(next);
    }}>
      <DialogTrigger render={<Button type="button" className={comicButton} variant="brand" />}>
        <PencilLine aria-hidden="true" /> {label}
      </DialogTrigger>
      <ComicDialogContent title={label} description="Cette présentation sera visible sur votre profil public." busy={busy}>
        <form onSubmit={save} className="space-y-4 p-5 sm:p-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor={id} className="text-sm font-bold">Bio</Label>
              <span id={`${id}-count`} className="tabular-nums text-muted-foreground">{value.length} / {maxCreatorBioLength}</span>
            </div>
            <Textarea
              id={id} maxLength={maxCreatorBioLength} aria-describedby={`${id}-count`}
              value={value} onChange={(event) => setValue(event.target.value)} disabled={busy}
              rows={5} placeholder="Parlez de vos histoires, de vos inspirations…"
              className="block bg-background text-base sm:text-sm"
            />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-3">
            <Button type="button" className={comicButton} variant="outline" disabled={busy} onClick={() => setOpen(false)}>Annuler</Button>
            <Button type="submit" className={comicButton} variant="brand" disabled={busy || value.trim() === bio}>
              {busy ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </DialogFooter>
        </form>
      </ComicDialogContent>
    </Dialog>
  );
}
