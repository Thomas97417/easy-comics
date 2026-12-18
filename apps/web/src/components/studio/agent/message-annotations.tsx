import { ArrowUpRight, MessageSquareText, PencilLine, X } from "lucide-react";
import { annotationKey, type Annotation } from "@my-better-t-app/backend/agent/annotations";
import { annotationLabel } from "@/lib/comic/agent/annotations";
import { IconButton } from "../studio-controls";
import { AnnotationBadge, AnnotationEditor } from "./annotations/editor";
import type { StoryboardDraft } from "./use-storyboard-draft";

export function MessageAnnotations({ notes, draft, inStoryboard = false }: {
  notes: Annotation[];
  draft?: StoryboardDraft;
  inStoryboard?: boolean;
}) {
  return (
    <ul
      aria-label={notes.some((note) => note.studio) ? "Annotations" : "Annotations du découpage"}
      className={draft && !inStoryboard ? "studio-scroll-area max-h-40 space-y-1.5 overflow-y-auto overscroll-contain px-2 pt-2" : "space-y-2 pt-1"}
    >
      {notes.map((note, index) => (
        <li key={annotationKey(note)} className="rounded-lg border border-primary/20 bg-accent/50 px-2.5 py-2 text-xs leading-4 wrap-anywhere">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-accent-foreground">
            {inStoryboard ? <AnnotationBadge number={index + 1} />
              : <MessageSquareText aria-hidden="true" className="size-3.5 shrink-0 text-primary" />}
            {draft && !inStoryboard && !note.studio ? (
              <button
                type="button" className="flex min-w-0 flex-1 items-center gap-1 text-left hover:underline"
                aria-label={"Voir dans le découpage · " + note.label} title={note.label}
                disabled={draft.busy} onClick={() => draft.locate(note)}
              >
                <span className="truncate">{note.label}</span>
                <ArrowUpRight aria-hidden="true" className="size-3 shrink-0" />
              </button>
            ) : <span className="min-w-0 flex-1">{annotationLabel(note)}</span>}
            {draft && (
              <IconButton
                label={"Retirer l’annotation · " + note.label} className="-my-1 -mr-1.5 size-6"
                disabled={draft.busy} onClick={() => draft.annotate(note, "")}
              >
                <X aria-hidden="true" className="size-3.5" />
              </IconButton>
            )}
          </div>
          {draft ? (
            <AnnotationEditor
              draft={draft} target={note}
              trigger={
                <button
                  type="button" aria-label={"Modifier l’annotation · " + note.label}
                  className="mt-1 flex w-full items-start justify-between gap-2 text-left hover:text-primary"
                >
                  <span className={inStoryboard ? "whitespace-pre-wrap" : "line-clamp-2 whitespace-pre-wrap"}>{note.text}</span>
                  <PencilLine aria-hidden="true" className="mt-0.5 size-3 shrink-0 text-muted-foreground" />
                </button>
              }
            />
          ) : <p className="mt-1 whitespace-pre-wrap">{note.text}</p>}
        </li>
      ))}
    </ul>
  );
}
