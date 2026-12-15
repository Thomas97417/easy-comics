import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { maxNarrativeSummary } from "@my-better-t-app/backend/agent/narrative";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { comicActionMessage } from "@/lib/comic/cloud";

export type Summary = { name: string; pageId: string; fingerprint: string; previous: string };

export function CorrectSummary({ draftKey, entry, close }: {
  draftKey: string; entry: Summary; close: () => void;
}) {
  const { name, ...version } = entry;
  const [summary, setSummary] = useState(entry.previous);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const correct = useMutation(api.agent.memory.correct);

  async function save() {
    setBusy(true);
    try {
      await correct({ draftKey, ...version, summary });
      close();
    } catch (error) {
      setError(comicActionMessage(error, "Impossible d’enregistrer ce résumé."));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2" onKeyDown={(event) => {
      if (event.key === "Escape" && !busy) {
        event.stopPropagation();
        close();
      }
    }}>
      <p className="font-medium wrap-anywhere text-foreground">Corriger le résumé · {name}</p>
      <Textarea
        autoFocus
        aria-label="Résumé de la page"
        className="min-h-32 rounded-md p-2 text-xs text-foreground"
        value={summary}
        disabled={busy}
        maxLength={maxNarrativeSummary}
        onChange={(event) => setSummary(event.target.value)}
      />
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <div className="flex flex-wrap justify-end gap-1">
        <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={close}>Annuler</Button>
        <Button type="button" size="xs" disabled={busy || !summary.trim() || summary.trim() === entry.previous} onClick={save}>
          {busy ? "Enregistrement…" : "Enregistrer le résumé"}
        </Button>
      </div>
    </div>
  );
}
