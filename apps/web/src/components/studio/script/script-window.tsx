import { Waypoints } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useDraftValue } from "@/hooks/use-draft-value";
import { cn } from "@/lib/utils";
import { useStory } from "./story-studio";

export function ScriptWindow(props: ComponentProps<typeof DialogContent>) {
  return <DialogContent initialFocus={false} {...props} className={cn(
    "flex h-[min(94dvh,1060px)] flex-col gap-0 overflow-hidden rounded-xl p-0 duration-0",
    "max-sm:h-dvh max-sm:max-w-full max-sm:rounded-none sm:max-w-[min(96vw,1540px)]",
    "data-nested-dialog-open:after:pointer-events-none data-nested-dialog-open:after:absolute",
    "data-nested-dialog-open:after:inset-0 data-nested-dialog-open:after:z-40",
    "data-nested-dialog-open:after:bg-black/25 data-nested-dialog-open:after:backdrop-blur-xs",
  )} />;
}

export function ScriptHeading({ title }: { title: string }) {
  return (
    <div className="min-w-0">
      <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
        <Waypoints className="size-4 shrink-0 text-primary" /> Trame
      </DialogTitle>
      <DialogDescription className="mt-1 truncate text-xs">{title}</DialogDescription>
    </div>
  );
}

export function ScriptNotice({ children }: { children: ReactNode }) {
  const { guideDraft, view, openSection, seriesSection } = useStory();
  const draft = useDraftValue(view === "references" ? undefined : guideDraft);
  return (
    <p className="text-[11px] leading-relaxed text-muted-foreground" aria-live="polite">
      {draft?.saving ? "Enregistrement de « Histoire et univers »…" :
        draft && draft.value !== draft.original ? <>
          <strong className="text-foreground">Histoire et univers · Texte non enregistré</strong>{" "}
          {(view !== "series" || (seriesSection && seriesSection !== "story")) && (
            <button type="button" className="font-medium text-primary hover:underline"
              onClick={() => openSection("story")}>Reprendre dans Série</button>
          )}
        </> : children}
    </p>
  );
}
