import { useRef, useState, type ReactElement } from "react";
import { Check, MessageSquareText, Plus, Trash2, X } from "lucide-react";
import {
  annotationKey, maxAnnotationLength, type Annotation, type AnnotationTarget,
} from "@my-better-t-app/backend/agent/annotations";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { IconButton } from "../studio-controls";
import type { StoryboardDraft } from "./use-storyboard-draft";

export function AnnotationEditor({ draft, target, note, trigger }: {
  draft: StoryboardDraft;
  target: AnnotationTarget;
  note?: Annotation;
  trigger: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);

  function save() {
    if (!text.trim() || draft.busy) return;
    draft.annotate(target, text);
    setOpen(false);
  }

  return (
    <Popover modal open={open} onOpenChange={(next) => {
      if (next) setText(note?.text ?? "");
      setOpen(next);
    }}>
      <PopoverTrigger render={trigger} disabled={draft.busy} />
      <PopoverContent
        align="end" side="top" sideOffset={10} initialFocus={input}
        className="max-h-[min(80dvh,var(--available-height))] w-80 max-w-[calc(100vw-1.5rem)] gap-2 overflow-y-auto rounded-xl border p-3 shadow-xl ring-0"
      >
        <div className="flex items-center gap-1.5">
          <MessageSquareText aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
          <PopoverTitle className="line-clamp-2 min-w-0 flex-1 text-xs font-semibold wrap-anywhere">
            {target.label}
          </PopoverTitle>
          <PopoverClose render={<IconButton label="Annuler" className="-my-1 -mr-1 size-6" />}>
            <X aria-hidden="true" className="size-3.5" />
          </PopoverClose>
        </div>
        <Textarea
          ref={input}
          rows={2}
          aria-label="Modification demandée"
          placeholder="Que doit changer l’agent ?"
          maxLength={maxAnnotationLength}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.stopPropagation();
            save();
          }}
          className="field-sizing-content max-h-40 min-h-16 shrink-0 resize-none bg-background px-2.5 text-[13px] leading-5 focus-visible:border-primary/60 focus-visible:ring-primary/10"
        />
        <div className="flex items-center justify-between gap-2">
          {note ? (
            <IconButton
              label="Supprimer l’annotation" className="size-7 hover:text-destructive" disabled={draft.busy}
              onClick={() => { draft.annotate(target, ""); setOpen(false); }}
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
            </IconButton>
          ) : <span className="text-[11px] text-muted-foreground">Envoi depuis le chat</span>}
          <Button type="button" size="sm" variant="secondary" className="rounded-full" disabled={draft.busy || !text.trim()} onClick={save}>
            {note ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
            {note ? "Enregistrer" : "Ajouter au chat"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function StoryboardRequest({ draft, targets: options, cancel, close }: {
  draft: StoryboardDraft;
  targets: AnnotationTarget[];
  cancel: () => void;
  close: () => void;
}) {
  const [selected, setSelected] = useState(() => {
    const initial = draft.focus ?? draft.notes.find((note) => options.some((o) => annotationKey(o) === annotationKey(note)));
    return Math.max(0, options.findIndex((o) => initial && annotationKey(o) === annotationKey(initial)));
  });
  const [texts, setTexts] = useState<Record<string, string>>({});
  const target = options[selected];
  const key = annotationKey(target);
  const note = draft.notes.find((item) => annotationKey(item) === key);
  const text = texts[key] ?? note?.text ?? "";

  return (
    <form className="flex min-h-0 flex-col" onSubmit={(event) => {
      event.preventDefault();
      if (!text.trim() || draft.busy) return;
      draft.annotate(target, text);
      close();
    }}>
      <div className="studio-scroll-area space-y-5 overflow-y-auto p-4 sm:p-6">
        <h3 className="text-base font-semibold">Demander une modification à l’IA</h3>
        <label className="grid gap-2 text-sm font-medium">
          <span>Élément à modifier</span>
          <select
            autoFocus
            className="h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm font-normal"
            value={selected}
            onChange={(event) => setSelected(Number(event.target.value))}
          >
            {options.map((option, i) => (
              <option key={annotationKey(option)} value={i}>
                {option.commandIndex === undefined && !option.sectionId ? "Planche entière · " : ""}{option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-2 text-sm font-medium">
          <span>Votre demande</span>
          <Textarea rows={4} maxLength={maxAnnotationLength} value={text}
            placeholder="Que doit changer l’agent ?"
            onChange={(event) => setTexts({ ...texts, [key]: event.target.value })}
            className="bg-background font-normal"
          />
        </label>
        <p className="text-xs text-muted-foreground">Vous pourrez compléter la demande dans le chat avant de l’envoyer.</p>
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t bg-muted/40 p-3 sm:px-6 sm:py-4">
        {note && (
          <Button type="button" className="mr-auto rounded-md" variant="ghost" onClick={() => { draft.annotate(target, ""); cancel(); }}>
            <Trash2 aria-hidden="true" /> Retirer
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={cancel}>Annuler</Button>
        <Button type="submit" className="rounded-md font-semibold" variant="brand" disabled={!text.trim() || draft.busy}>
          Voir dans le chat
        </Button>
      </footer>
    </form>
  );
}
