import { useRef, useState, type ReactElement, type RefObject } from "react";
import { Check, Trash2, X } from "lucide-react";
import { maxAnnotationLength, type AnnotationTarget } from "@my-better-t-app/backend/agent/annotations";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { annotationIndex } from "@/lib/comic/agent/annotations";
import { cn } from "@/lib/utils";
import { IconButton } from "../../studio-controls";
import { DictationBar, DictationButton } from "../dictation/controls";
import { useDictation } from "../dictation/use-dictation";
import type { StoryboardDraft } from "../use-storyboard-draft";

type Props = {
  draft: StoryboardDraft;
  target: AnnotationTarget;
  trigger: ReactElement;
  anchor?: RefObject<HTMLSpanElement | null>;
  onDismiss?: () => void;
};

export function AnnotationBadge({ number, className }: { number: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cn(
      "grid size-5 shrink-0 place-items-center rounded-full bg-brand text-[11px] font-semibold text-brand-foreground", className,
    )}>{number}</span>
  );
}

export function AnnotationEditor({ draft, target, trigger, anchor, onDismiss }: Props) {
  const [open, setOpen] = useState(!!onDismiss);
  const input = useRef<HTMLTextAreaElement>(null);
  const notes = draft.batch?.notes ?? draft.notes;
  const note = notes[annotationIndex(notes, target)];

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) onDismiss?.();
  }

  function save(text: string) {
    if (draft.busy) return;
    draft.annotate(target, text);
    changeOpen(false);
  }

  return (
    <Popover modal open={open} onOpenChange={changeOpen}>
      <PopoverTrigger render={trigger} disabled={draft.busy} />
      <PopoverContent
        anchor={anchor} side={anchor || onDismiss ? "bottom" : "top"} align={anchor || onDismiss ? "center" : "end"} sideOffset={12}
        initialFocus={input}
        className="max-h-[min(80dvh,var(--available-height))] w-88 max-w-[calc(100vw-1.5rem)] gap-0 overflow-y-auto rounded-3xl border bg-popover p-2 shadow-xl ring-0"
      >
        <AnnotationBubble draft={draft} target={target} input={input} open={open} initial={note?.text} save={save} />
      </PopoverContent>
    </Popover>
  );
}

function AnnotationBubble({ draft, target, input, open, initial, save }: Pick<Props, "draft" | "target"> & {
  input: RefObject<HTMLTextAreaElement | null>;
  open: boolean;
  initial?: string;
  save: (text: string) => void;
}) {
  const [text, setText] = useState(initial ?? "");
  const { dictation } = draft;
  const voice = useDictation({ ...dictation, visible: open && dictation.visible }, dictation.draftKey, input, setText);
  const excess = text.length - maxAnnotationLength;
  const canSave = !voice.state && !draft.busy && !!text.trim() && excess <= 0;
  const action = initial ? "Enregistrer l’annotation" : "Ajouter l’annotation";
  return (
    <>
      <div className="flex items-center gap-1 pl-2">
        <PopoverTitle className="min-w-0 flex-1 truncate text-[11px] font-medium text-muted-foreground" title={target.label}>
          {target.label}
        </PopoverTitle>
        {initial && !voice.state && (
          <IconButton label="Supprimer l’annotation" className="size-7 rounded-full hover:text-destructive"
            disabled={draft.busy} onClick={() => save("")}>
            <Trash2 aria-hidden="true" className="size-3.5" />
          </IconButton>
        )}
        <PopoverClose render={<IconButton label="Fermer la bulle" className="size-7 rounded-full" />}>
          <X aria-hidden="true" className="size-3.5" />
        </PopoverClose>
      </div>
      <div className="flex items-end gap-1">
        <Textarea
          ref={input}
          rows={1}
          aria-label="Modification demandée"
          placeholder="Décrivez la modification…"
          maxLength={maxAnnotationLength}
          aria-invalid={excess > 0}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.stopPropagation();
            if (canSave) save(text.trim());
          }}
          className="field-sizing-content max-h-36 min-h-9 flex-1 resize-none rounded-none border-0 px-2 py-2 text-sm leading-5 focus-visible:ring-0"
        />
        {!voice.state && (
          <div className="flex h-9 items-center gap-1.5">
            <DictationButton provider={dictation.provider} disconnected={dictation.disconnected}
              disabled={draft.busy || !dictation.visible} start={voice.start} />
            <Button type="button" className="size-9 rounded-full" size="icon"
              disabled={!canSave} aria-label={action} title={action} onClick={() => save(text.trim())}>
              <Check aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
      {voice.state && <DictationBar state={voice.state} cancel={voice.cancel} />}
      {excess > 0 && <p role="alert" className="px-2 py-1 text-xs text-destructive">Retirez {excess} caractères.</p>}
    </>
  );
}
