import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useDraftValue } from "@/hooks/use-draft-value";
import { storyPages, type NarrativeEntry } from "@/lib/comic/agent/narrative";
import type { Comic } from "@/lib/comic/model";
import { NarrativePages } from "../agent/narrative-pages";
import { CorrectSummary } from "./correct-summary";
import { useStory } from "./story-studio";

export function PageSummaries({ comic }: { comic: Comic }) {
  const { references, summaries, closeSummaries, show } = useStory();
  const preview = useDraftValue(references);
  const pages = useMemo(() => storyPages(comic, comic.pages.at(-1)!.id), [comic]);
  const [editing, setEditing] = useState<NarrativeEntry | undefined>(summaries?.entry);
  const [saving, setSaving] = useState(false);
  const returnFocus = useRef<HTMLButtonElement | null>(null);

  useLayoutEffect(() => {
    if (!editing && returnFocus.current) {
      returnFocus.current.focus({ preventScroll: true });
      returnFocus.current = null;
    }
  }, [editing]);

  return (
    <Dialog open disablePointerDismissal={!!editing} onOpenChange={(open, details) => {
      if (open) return;
      if (!editing) return closeSummaries();
      details.cancel();
      if (!saving) setEditing(undefined);
    }}>
      <DialogContent showCloseButton={!editing}
        className="flex max-h-[min(90dvh,46rem)] flex-col gap-0 overflow-hidden rounded-xl border p-0 sm:max-w-2xl">
        <header className="shrink-0 border-b py-4 pr-11 pl-4 sm:pl-6">
          <DialogTitle>{editing ? "Modifier le résumé" : "Résumés des pages"}</DialogTitle>
          <DialogDescription className="mt-1 line-clamp-2 wrap-anywhere">
            {editing ? editing.page.name : "Les résumés alimentent la mémoire narrative du chapitre."}
          </DialogDescription>
        </header>
        {!preview ? <p role="status" className="p-5">Chargement des résumés…</p> : <>
          {pages.length ? (
            <NarrativePages story={pages} memory={preview.memory} hidden={!!editing}
              edit={(entry, button) => { returnFocus.current = button; setEditing(entry); }} />
          ) : <p className="p-5 text-muted-foreground">Ajoutez un texte ou un dessin sur une planche pour rédiger son résumé.</p>}
          {editing ? (
            <CorrectSummary draftKey={preview.draftKey} entry={editing} saving={saving} setSaving={setSaving}
              close={() => setEditing(undefined)} />
          ) : (
            <footer className="flex shrink-0 items-center justify-between gap-2 border-t px-4 py-3 sm:px-6">
              <button type="button" className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                onClick={() => show("references")}>Voir les références IA <ArrowUpRight className="size-3.5" /></button>
              <DialogClose render={<Button type="button" variant="secondary" className="rounded-md" />}>Terminé</DialogClose>
            </footer>
          )}
        </>}
      </DialogContent>
    </Dialog>
  );
}
