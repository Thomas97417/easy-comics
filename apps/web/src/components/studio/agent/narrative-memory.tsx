import { useLayoutEffect, useRef, useState } from "react";
import { BookOpenText, ChevronRight, PencilLine } from "lucide-react";
import { maxNarrativePreviews } from "@my-better-t-app/backend/agent/narrative";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import type { Memory, NarrativeEntry, Story } from "@/lib/comic/agent/narrative";
import { cn } from "@/lib/utils";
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

  if (!story.length) return null;
  const count = story.length + (story.length === 1 ? " page" : " pages");
  const Icon = editing ? PencilLine : BookOpenText;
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
      <div className="mb-2 flex shrink-0 items-center rounded-lg border bg-muted/40">
        <DialogTrigger
          type="button"
          className="group flex min-w-0 flex-1 items-center gap-2 rounded-l-lg border-r px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted"
        >
          <BookOpenText aria-hidden="true" className={cn("size-4 shrink-0", enabled && "text-primary")} />
          <span className={cn("truncate font-medium", enabled && "text-foreground")}>Mémoire narrative</span>
          <span className="ml-auto shrink-0 text-[11px]">{enabled ? count : "Désactivée"}</span>
          <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 group-hover:text-foreground" />
        </DialogTrigger>
        <Switch
          {...toggle}
          className="mx-3"
          aria-label="Inclure la mémoire narrative dans cette conversation"
          title="Inclure la mémoire narrative dans cette conversation"
        />
      </div>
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
