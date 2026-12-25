import { useId, useState } from "react";
import { useMutation } from "convex/react";
import { Check, LoaderCircle } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { maxNarrativeSummary } from "@my-better-t-app/backend/agent/narrative";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { NarrativeEntry } from "@/lib/comic/agent/narrative";
import { comicActionMessage } from "@/lib/comic/errors";
import { cn } from "@/lib/utils";
import { ComicSurface } from "../comic-surface";

type Props = {
  draftKey: string;
  entry: NarrativeEntry;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  close: () => void;
};

export function CorrectSummary({ draftKey, entry, saving, setSaving, close }: Props) {
  const { page, fingerprint, prior, cached, excerpt } = entry;
  const [summary, setSummary] = useState(cached?.summary ?? excerpt);
  const [error, setError] = useState("");
  const correct = useMutation(api.agent.memory.correct);
  const fieldId = useId();
  const text = summary.trim();
  const over = summary.length > maxNarrativeSummary;
  const canSave = !saving && !over && !!text && text !== cached?.summary;

  async function save() {
    if (!canSave) return;
    setSaving(true);
    setError("");
    try {
      await correct({
        draftKey, pageId: page.id, fingerprint, summary: text,
        previousFingerprint: prior?.fingerprint, previous: prior?.summary,
      });
      close();
    } catch (error) {
      setError(comicActionMessage(error, "Impossible d’enregistrer ce résumé."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="studio-scroll-area grid min-h-0 gap-5 overflow-y-auto overscroll-contain p-4 sm:grid-cols-[10rem_1fr] sm:p-6">
        <div className="studio-workspace hidden max-h-64 place-items-center rounded-lg border p-3 sm:grid">
          <ComicSurface page={page} previewWidth={300} className="studio-paper max-h-56 max-w-full" />
        </div>
        <div className="min-w-0">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label htmlFor={fieldId} className="text-[13px] font-semibold">Résumé de la page</label>
            <span id={fieldId + "-count"} className={cn("text-xs text-muted-foreground tabular-nums", over && "text-destructive")}>
              {summary.length} / {maxNarrativeSummary}
            </span>
          </div>
          <Textarea
            autoFocus id={fieldId} rows={7}
            className="block min-h-32 text-sm leading-5"
            value={summary}
            disabled={saving}
            aria-invalid={over}
            aria-describedby={fieldId + "-count " + fieldId + "-hint"}
            placeholder="Que doit retenir l’agent de cette page ?"
            onChange={(event) => setSummary(event.target.value)}
            onKeyDown={(event) => {
              if (!event.nativeEvent.isComposing && event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                void save();
              }
            }}
          />
          <p id={fieldId + "-hint"} className={cn("mt-2 text-pretty text-muted-foreground", over && "text-destructive")}>
            {over ? `Raccourcissez le texte à ${maxNarrativeSummary} caractères maximum.`
              : "Ce résumé privé reste dans la mémoire narrative du chapitre, même si vous modifiez la planche."}
          </p>
          {error && <p role="alert" className="mt-2 text-destructive">{error}</p>}
          {cached?.summary && excerpt && (
            <details className="mt-3">
              <summary className="cursor-pointer font-medium">Extrait de la planche</summary>
              <p className="mt-2 rounded-md bg-muted p-3 whitespace-pre-line wrap-anywhere">{excerpt}</p>
            </details>
          )}
        </div>
      </div>
      <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t bg-muted/30 px-4 py-3 sm:px-6">
        <Button type="button" className="rounded-md" variant="outline" disabled={saving} onClick={close}>
          Annuler
        </Button>
        <Button type="button" className="rounded-md" disabled={!canSave} aria-busy={saving} onClick={save}>
          {saving ? <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" /> : <Check aria-hidden="true" />}
          {saving ? "Enregistrement…" : "Enregistrer le résumé"}
        </Button>
      </footer>
    </>
  );
}
