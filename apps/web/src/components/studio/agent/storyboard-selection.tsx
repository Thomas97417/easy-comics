import { useRef } from "react";
import { FileText } from "lucide-react";
import type { AnnotationTarget } from "@my-better-t-app/backend/agent/annotations";
import { IconButton } from "../studio-controls";
import { annotationIndex } from "@/lib/comic/agent/annotations";
import { cn } from "@/lib/utils";
import { AnnotationBadge, AnnotationEditor } from "./annotations/editor";
import type { StoryboardDraft } from "./use-storyboard-draft";

export type Selection = {
  draft: StoryboardDraft;
  targets: AnnotationTarget[];
  hideMarkers: boolean;
  toggleMarkers: () => void;
  finish: () => void;
};

// Separate buttons cover the case and its children. The topmost zone wins, even
// over an image link, a download button or a prompt disclosure.
export function AnnotationZone({ selection, index }: { selection: Selection; index?: number }) {
  const marker = useRef<HTMLSpanElement>(null);
  const target = selection.targets.find((item) => item.commandIndex === index);
  if (!target) return null;
  const { draft } = selection;
  const number = annotationIndex(draft.batch?.notes ?? draft.notes, target) + 1;
  return (
    <AnnotationEditor
      draft={draft} target={target} anchor={marker}
      trigger={
        <button type="button" aria-label={"Cibler · " + target.label}
          data-hide-markers={selection.hideMarkers || undefined}
          aria-description={number ? "Modifier l’annotation " + number : undefined}
          className={cn("storyboard-target absolute", index === undefined ? "inset-0 z-10" : "-inset-1.5 z-20 rounded-md")}
          onPointerDown={({ currentTarget, clientX, clientY }) => {
            const rect = currentTarget.getBoundingClientRect();
            currentTarget.style.setProperty("--pick-x", clientX - rect.left + "px");
            currentTarget.style.setProperty("--pick-y", clientY - rect.top + "px");
            // Keep short blocks (especially the dialogue) readable above or below the popover.
            currentTarget.toggleAttribute("data-short", rect.height < 144);
          }}
          onKeyDown={({ currentTarget }) => {
            currentTarget.style.removeProperty("--pick-x");
            currentTarget.style.removeProperty("--pick-y");
          }}
        >
          <span ref={marker} className="storyboard-anchor pointer-events-none absolute" />
          {!!number && !selection.hideMarkers && <AnnotationBadge number={number} className="absolute top-1.5 right-1.5 ring-2 ring-card" />}
        </button>
      }
    />
  );
}

export function AnnotatePage({ selection }: { selection: Selection }) {
  const page = selection.targets.find((item) => !item.sectionId && item.commandIndex === undefined);
  const hasCase = selection.targets.some((item) => item.sectionId);
  if (!page || (!hasCase && !page.studio)) return null;
  const { draft } = selection;
  const number = annotationIndex(draft.batch?.notes ?? draft.notes, page) + 1;
  return (
    <AnnotationEditor draft={draft} target={page}
      trigger={<IconButton label="Planche entière" className="relative">
        <FileText aria-hidden="true" />
        {!!number && !selection.hideMarkers && <AnnotationBadge number={number} className="absolute -top-0.5 -right-0.5 size-4 text-[10px]" />}
      </IconButton>}
    />
  );
}
