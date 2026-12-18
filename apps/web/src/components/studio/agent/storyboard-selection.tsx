import { useRef } from "react";
import { FileText, MousePointer2 } from "lucide-react";
import type { AnnotationTarget } from "@my-better-t-app/backend/agent/annotations";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AnnotationEditor } from "./storyboard-annotation";
import type { StoryboardDraft } from "./use-storyboard-draft";

export type Selection = {
  draft: StoryboardDraft;
  targets: AnnotationTarget[];
  close: () => void;
};

// Separate buttons cover the case and its children. The topmost zone wins, even
// over an image link, a download button or a prompt disclosure.
export function AnnotationZone({ selection, index }: { selection: Selection; index?: number }) {
  const marker = useRef<HTMLSpanElement>(null);
  const target = selection.targets.find((item) => item.commandIndex === index);
  if (!target) return null;
  return (
    <AnnotationEditor
      draft={selection.draft} target={target} onSave={selection.close} anchor={marker}
      trigger={
        <button type="button" aria-label={"Cibler · " + target.label}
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
          <span ref={marker} className="pointer-events-none absolute" />
        </button>
      }
    />
  );
}

export function SelectionBar({ selection, cancel }: { selection: Selection; cancel: () => void }) {
  const page = selection.targets.find((item) => !item.sectionId && item.commandIndex === undefined);
  const hasCase = selection.targets.some((item) => item.sectionId);
  return (
    <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t bg-muted/40 p-3 sm:px-6 sm:py-4">
      <p role="status" className="mr-auto flex w-full items-center gap-2 text-xs font-medium sm:w-auto">
        <MousePointer2 className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        {hasCase ? "Sélectionnez la case ou un élément" : "Sélectionnez une zone"}
      </p>
      {page && hasCase && (
        <AnnotationEditor draft={selection.draft} target={page} onSave={selection.close}
          trigger={<Button type="button" variant="outline" className="rounded-md">
            <FileText aria-hidden="true" /> Planche entière
          </Button>}
        />
      )}
      <Button type="button" variant="ghost" className="ml-auto rounded-md sm:ml-0" onClick={cancel}>Annuler</Button>
    </footer>
  );
}
