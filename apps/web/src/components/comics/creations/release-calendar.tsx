import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { comicActionMessage, type SavedProject } from "@/lib/comic/cloud";
import type { ReleaseTime } from "@/lib/comic/release-time";
import { cn } from "@/lib/utils";
import { ComicDialogContent } from "../comic-dialog";
import { creationInput } from "./creation-ui";
import { ReleaseTimePicker } from "./release-time-picker";

function localTime(at: number) {
  return new Date(at).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
}

export function ReleaseFields({ existing, time, setTime, season, setSeason, busy }: {
  existing: boolean; time?: ReleaseTime; season: string; busy: boolean;
  setTime: (time?: ReleaseTime) => void; setSeason: (season: string) => void;
}) {
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-4 text-sm">
      <label className="flex items-center justify-between gap-2">
        <span className="font-bold">Saison <span className="ml-1 text-xs font-medium text-muted-foreground">(facultatif)</span></span>
        <Input type="number" min={1} max={999} className={cn(creationInput, "h-10 w-24")} value={season}
          onChange={(event) => setSeason(event.target.value)} />
      </label>
      {existing ? (
        <div className="space-y-3 border-t pt-4">
          <label className="flex cursor-pointer items-center justify-between gap-3 font-bold">
            Programmer la sortie
            <Switch disabled={busy} checked={!!time} onCheckedChange={on => setTime(on ? { minute: 0 } : undefined)} />
          </label>
          {time && <ReleaseTimePicker time={time} onChange={setTime} disabled={busy} />}
        </div>
      ) : <p className="text-xs text-muted-foreground">Pour programmer la sortie, choisissez une série existante dans « Mes créations ».</p>}
    </fieldset>
  );
}

export function ScheduledRelease({ project, at, onClose }: { project: SavedProject; at: number; onClose: () => void }) {
  const cancel = useMutation(api.comics.publishing.cancelRelease);
  const [busy, setBusy] = useState(false);
  async function stop() {
    setBusy(true);
    try {
      await cancel({ projectId: project._id, at });
      toast.success("Programmation annulée. Le projet reste privé.");
      onClose();
    } catch (error) {
      toast.error(comicActionMessage(error, "Impossible d’annuler la programmation."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <ComicDialogContent title="Chapitre programmé" busy={busy}>
        <div className="space-y-5 p-6">
          <DialogDescription className="text-sm wrap-anywhere">
            « {project.scheduledTitle} » sortira le {localTime(at)}.
            {project.scheduledRevision !== project.revision && " Vos dernières modifications resteront privées."}
            {" "}Pour modifier la version à publier ou la date, annulez cette programmation puis programmez à nouveau le chapitre.
          </DialogDescription>
          <Button variant="outline" disabled={busy} onClick={() => void stop()}>Annuler la programmation</Button>
        </div>
      </ComicDialogContent>
    </Dialog>
  );
}
