import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { comicActionMessage, type SavedProject } from "@/lib/comic/cloud";
import { ComicDialogContent } from "../comic-dialog";
import { SectionHeading } from "./creation-ui";

function localTime(at: number) {
  return new Date(at).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
}

export function ReleaseFields({ existing, date, setDate, season, setSeason, busy }: {
  existing: boolean; date?: string; season: string; busy: boolean;
  setDate: (date?: string) => void; setSeason: (season: string) => void;
}) {
  return (
    <fieldset disabled={busy} className="space-y-3 text-sm">
      <label className="flex items-center justify-between gap-2">
        Saison (facultatif)
        <Input type="number" min={1} max={999} className="w-24 rounded-md" value={season}
          onChange={(event) => setSeason(event.target.value)} />
      </label>
      {existing ? (
        <label className="flex items-center gap-2 font-semibold">
          <Checkbox checked={date !== undefined} onCheckedChange={(on) => setDate(on ? "" : undefined)} />
          Programmer la sortie
        </label>
      ) : <p className="text-xs text-muted-foreground">Pour programmer la sortie, choisissez une série déjà créée dans Mes séries.</p>}
      {date !== undefined && (
        <label className="block space-y-2">
          <span>Date et heure locales · {Intl.DateTimeFormat().resolvedOptions().timeZone}</span>
          <Input type="datetime-local" value={date} required className="rounded-md" onChange={(event) => setDate(event.target.value)} />
          <span className="block text-xs text-muted-foreground">La version actuelle sera publiée à cette date, dans l’ordre des sorties. Les modifications ultérieures du brouillon resteront privées.</span>
        </label>
      )}
    </fieldset>
  );
}

export function ReleaseCalendar() {
  const { isAuthenticated } = useConvexAuth();
  const releases = useQuery(api.comicProjects.calendar, isAuthenticated ? {} : "skip");
  if (!releases?.length) return null;
  return (
    <section className="space-y-3" aria-labelledby="release-calendar">
      <SectionHeading id="release-calendar" title="Sorties prévues" />
      <ul className="divide-y rounded-lg border bg-card">
        {releases.map(({ projectId, title, at }) => (
          <li key={projectId}>
            <Link to="/mes-creations" search={{ publier: projectId }} className="block p-3 text-sm hover:bg-accent">
              <strong className="block truncate">{title}</strong>
              <span className="text-xs text-muted-foreground">{localTime(at)} · Programmé</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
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
