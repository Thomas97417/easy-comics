import { useLayoutEffect, useRef, useState } from "react";
import { BookOpen, BookOpenCheck, ChevronRight, PencilLine } from "lucide-react";
import { maxNarrativePreviews } from "@my-better-t-app/backend/agent/narrative";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import type { Memory, NarrativeEntry, Story } from "@/lib/comic/agent/narrative";
import { comicPages } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { PageThumbnail } from "../page-list-button";
import { CorrectSummary } from "./correct-summary";
import { NarrativePages } from "./narrative-pages";

type Props = {
  draftKey: string;
  story: Story;
  memory: Memory;
  enabled: boolean;
  onEnabledChange: (value: boolean) => void;
  busy?: boolean;
};

export function NarrativeMemory({ draftKey, story, memory, enabled, onEnabledChange, busy }: Props) {
  const [editing, setEditing] = useState<NarrativeEntry>();
  const [saving, setSaving] = useState(false);
  const returnFocus = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (!editing && returnFocus.current) {
      returnFocus.current.focus({ preventScroll: true });
      returnFocus.current = null;
    }
  }, [editing]);

  const count = comicPages(story.length);
  const Book = enabled ? BookOpenCheck : BookOpen;
  const Icon = editing ? PencilLine : Book;
  const toggle = { checked: enabled, disabled: busy, onCheckedChange: onEnabledChange };

  return (
    <Dialog
      disablePointerDismissal={!!editing}
      onOpenChange={(open, details) => {
        if (!open && editing) {
          details.cancel();
          if (!saving) setEditing(undefined);
        }
      }}
    >
      <section className={cn("overflow-hidden rounded-xl border bg-card", enabled && "border-primary/35")}>
        <label className={cn("flex cursor-pointer items-center gap-2.5 p-3", enabled && "bg-accent/65")}>
          <Book aria-hidden="true" className={cn("size-5 shrink-0", enabled ? "text-primary" : "text-muted-foreground")} />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold">Mémoire narrative</span>
            <span className="block text-[11px] text-muted-foreground">
              {enabled ? "Active" : "Inactive"} dans cette conversation
            </span>
          </span>
          <Switch {...toggle} aria-label="Inclure la mémoire narrative dans cette conversation" />
        </label>
        {story.length ? (
          <DialogTrigger
            type="button"
            className="group flex w-full items-center gap-3 border-t px-3 py-2.5 text-left transition-colors hover:bg-muted focus-visible:-outline-offset-2"
          >
            <span aria-hidden="true" className="flex shrink-0 -space-x-4">
              {story.slice(-3).map(({ page }) => (
                <PageThumbnail key={page.id} page={page} className="h-10 w-7 rounded-sm bg-card ring-2 ring-card" />
              ))}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold">Consulter le récit</span>
              <span className="block text-[11px] text-muted-foreground">{count} · Jusqu’à la page active</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
          </DialogTrigger>
        ) : (
          <p className="border-t p-3 text-pretty text-muted-foreground">
            Ajoutez du texte ou un dessin à la planche pour commencer le récit.
          </p>
        )}
      </section>
      <DialogContent
        showCloseButton={!editing}
        className="flex max-h-[min(90dvh,46rem)] flex-col gap-0 overflow-hidden rounded-xl border p-0 shadow-xl ring-0 sm:max-w-2xl"
      >
        <header className="flex shrink-0 items-center gap-3 border-b py-4 pr-11 pl-4 sm:pl-6">
          <span className="hidden size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground sm:grid">
            <Icon aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <DialogTitle className="comic-type text-lg">
              {editing ? "Modifier le résumé" : "Mémoire narrative"}
            </DialogTitle>
            <DialogDescription className="mt-1 truncate">
              {editing ? editing.page.name : count + " · Jusqu’à la page active"}
            </DialogDescription>
          </div>
        </header>
        <NarrativePages
          story={story}
          memory={memory}
          hidden={!!editing}
          edit={(entry, button) => {
            returnFocus.current = button;
            setEditing(entry);
          }}
        />
        {editing ? (
          <CorrectSummary draftKey={draftKey} entry={editing} saving={saving} setSaving={setSaving}
            close={() => setEditing(undefined)} />
        ) : (
          <footer className="flex shrink-0 items-center justify-between gap-3 border-t bg-muted/30 px-4 py-3 sm:px-6">
            <label className="flex cursor-pointer items-center gap-2.5">
              <Switch {...toggle} aria-label="Inclure dans cette conversation" />
              <span className="font-medium">
                Inclure dans cette conversation
                <span className="block text-[11px] font-normal text-muted-foreground">
                  Le récit et jusqu’à {maxNarrativePreviews} aperçus
                </span>
              </span>
            </label>
            <DialogClose render={<Button type="button" variant="secondary" className="rounded-md" />}>
              Terminé
            </DialogClose>
          </footer>
        )}
      </DialogContent>
    </Dialog>
  );
}
