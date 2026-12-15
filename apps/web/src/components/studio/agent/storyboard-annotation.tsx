import { useRef, useState, type ReactElement, type ReactNode } from "react";
import { Check, MessageSquarePlus, MessageSquareText, Plus, Trash2, X } from "lucide-react";
import {
  annotationKey, maxAnnotationLength, type Annotation, type AnnotationTarget,
} from "@my-better-t-app/backend/agent/annotations";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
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

export function AnnotationBlock({ draft, target: element, heading, children, className }: {
  draft?: StoryboardDraft;
  target: AnnotationTarget;
  heading: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const target = { ...element, sourceTurnId: draft?.sourceTurnId };
  const key = annotationKey(target);
  const note = draft?.notes.find((item) => annotationKey(item) === key);
  const focused = draft?.focus && annotationKey(draft.focus) === key;
  const Icon = note ? MessageSquareText : MessageSquarePlus;
  const wholePage = target.commandIndex === undefined && !target.sectionId;
  return (
    <div className={cn(
      "relative space-y-1.5 has-[[data-popup-open]]:bg-accent/35 has-[[data-popup-open]]:ring-1 has-[[data-popup-open]]:ring-primary/70 has-[[data-popup-open]]:ring-inset",
      focused && "focus-within:bg-accent/35 focus-within:ring-1 focus-within:ring-primary/70 focus-within:ring-inset",
      className,
    )}>
      <div className="flex items-center gap-2">
        {heading}
        {draft && (
          <AnnotationEditor
            draft={draft} target={target} note={note}
            trigger={
              <IconButton
                ref={focused ? draft.anchor : undefined}
                label={(note ? "Modifier l’annotation" : "Annoter") + " · " + target.label}
                className={cn(
                  "-my-1.5 -mr-1.5 ml-auto size-7 rounded-full text-primary hover:bg-accent aria-expanded:bg-primary! aria-expanded:text-primary-foreground!",
                  note && "bg-accent text-primary",
                  wholePage && "w-auto gap-1.5 px-2 text-xs",
                )}
              >
                <Icon aria-hidden="true" className="size-4" />
                {wholePage && <span>{note ? "Annotation" : "Annoter"}</span>}
              </IconButton>
            }
          />
        )}
      </div>
      {children}
      {note && (
        <p className="mt-2 line-clamp-3 rounded-md border-l-2 border-primary/70 bg-accent/65 px-2.5 py-1.5 text-xs leading-5 whitespace-pre-wrap text-accent-foreground">
          {note.text}
        </p>
      )}
    </div>
  );
}
