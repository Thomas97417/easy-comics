import { useRef, useState } from "react";
import type { Annotation, AnnotationTarget } from "@my-better-t-app/backend/agent/annotations";
import { annotationIndex } from "@/lib/comic/agent/annotations";
import type { StoryboardPage } from "@/lib/comic/agent/storyboard";
import type { Dictation } from "./dictation/use-dictation";
import type { Turn } from "./types";
import type { DraftGallery } from "./use-draft-images";

type DraftState = {
  id?: Turn["_id"];
  changes: Record<number, string>;
  notes: Annotation[];
  focus?: AnnotationTarget;
};

export function useStoryboardDraft(active: Turn | undefined, busy: boolean, dictation: Dictation & { draftKey: string }) {
  const id = active?.status === "approval" ? active._id : undefined;
  const [draft, setDraft] = useState<DraftState>({ id, changes: {}, notes: [] });
  const field = useRef<HTMLTextAreaElement>(null);
  const anchor = useRef<HTMLParagraphElement>(null);

  // Only edits to the pending plan expire with it. Notes on older plans belong to the chat.
  if (draft.id !== id) {
    setDraft({ id, changes: {}, notes: draft.notes.filter((note) => note.studio || note.sourceTurnId !== draft.id) });
  }
  const targetsActive = !!active && draft.notes.some((note) => note.sourceTurnId === active._id);
  const revisingPreview = active?.status === "ready" && targetsActive;
  const historicalOnly = draft.notes.length > 0 && !targetsActive;
  const revisionOf = historicalOnly ? undefined : revisingPreview ? active._id : id;

  function annotate(target: AnnotationTarget, text: string) {
    setDraft((current) => {
      const notes = [...current.notes];
      const index = annotationIndex(notes, target);
      if (text.trim()) notes[index < 0 ? notes.length : index] = { ...target, text: text.trim() };
      else if (index >= 0) notes.splice(index, 1);
      return { ...current, notes };
    });
  }

  function rename(page: StoryboardPage, value: string) {
    const index = page.nameIndex;
    if (index === undefined) return;
    setDraft((current) => {
      const previous = current.changes[index]?.trim() || page.name;
      const name = value.trim() || page.name;
      const notes = current.notes.map((note) => !note.studio && note.sourceTurnId === id && note.pageId === page.id
        ? { ...note, label: name + note.label.slice(previous.length) }
        : note,
      );
      return { ...current, notes, changes: { ...current.changes, [index]: value } };
    });
  }

  return {
    ...draft, busy, dictation, field, anchor, annotate, rename, revisionOf, revisingPreview,
    clearAnnotations: (source?: Turn["_id"]) => setDraft((current) => ({
      ...current, notes: current.notes.filter((note) => source ? note.sourceTurnId !== source : !note.studio),
    })),
    clear: () => setDraft((current) => ({ id: current.id, changes: {}, notes: [] })),
    edits: Object.entries(draft.changes).map(([index, value]) => ({ index: Number(index), value })),
    invalid: Object.values(draft.changes).some((value) => !value.trim()),
    edit: (index: number, value: string) => setDraft((current) => ({
      ...current, changes: { ...current.changes, [index]: value },
    })),
    locate: (focus?: AnnotationTarget) => setDraft((current) => ({ ...current, focus })),
  };
}

export type StoryboardDraft = ReturnType<typeof useStoryboardDraft> & {
  sourceTurnId?: Turn["_id"];
  batch?: {
    notes: Annotation[];
    gallery?: DraftGallery;
    issue?: string;
    notice?: string;
    send: () => Promise<boolean>;
  };
};

// Different proposals routinely reuse the same page aliases and command indices.
export function draftForTurn(draft: StoryboardDraft, turn: Turn): StoryboardDraft {
  return {
    ...draft,
    sourceTurnId: turn._id,
    changes: draft.id === turn._id ? draft.changes : {},
    focus: draft.focus?.sourceTurnId === turn._id ? draft.focus : undefined,
    notes: draft.notes.filter((note) => note.sourceTurnId === turn._id),
  };
}
