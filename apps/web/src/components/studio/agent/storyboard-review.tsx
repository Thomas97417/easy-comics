import { Check, CheckCheck, Eye, X } from "lucide-react";
import { frameKey } from "@my-better-t-app/backend/agent/review";
import { Button } from "@/components/ui/button";
import type { StoryboardSection } from "@/lib/comic/agent/storyboard";
import { cn } from "@/lib/utils";
import type { PlanReview } from "./use-plan-review";

export function sectionKeys(section: StoryboardSection, review: PlanReview) {
  const keys = section.steps.map(({ index }) => String(index));
  if (section.groupIndex !== undefined) keys.push(String(section.groupIndex));
  if (section.frameId && review.keys.includes(frameKey(section.frameId))) keys.push(frameKey(section.frameId));
  return keys;
}

export function Choice({ review, keys, label, whole }: {
  review: PlanReview; keys: string[]; label: string; whole?: boolean;
}) {
  if (!keys.length) return null;
  const rejected = keys.filter((key) => review.excluded.includes(key)).length;
  const none = rejected === keys.length;
  const all = !rejected;
  if (!review.decide) return (
    <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">
      {none ? "Refusé" : all ? "Appliqué" : "Partiel"}
    </span>
  );
  return (
    <div role="group" aria-label={label} className="-my-1 ml-auto flex shrink-0 items-center gap-0.5 rounded-lg border bg-background p-0.5">
      {([true, false] as const).map((accept) => {
        const name = accept ? "Accepter" : "Refuser";
        const title = name + " · " + label;
        const Icon = accept ? Check : X;
        return (
          <Button
            key={name}
            type="button" size="sm" variant="ghost"
            className={cn(
              "h-6 gap-1 rounded-[5px] px-1.5 text-xs text-muted-foreground",
              accept
                ? "aria-pressed:bg-emerald-500/15 aria-pressed:text-emerald-700 dark:aria-pressed:text-emerald-400"
                : "aria-pressed:bg-destructive/15 aria-pressed:text-destructive",
            )}
            title={title} aria-label={title} aria-pressed={accept ? all : none}
            onClick={() => review.decide?.(keys, accept)}
          >
            <Icon aria-hidden="true" className="size-3.5" />
            {whole && <span className="hidden sm:inline">{name}</span>}
          </Button>
        );
      })}
    </div>
  );
}

export function ReviewBar({ review }: { review: PlanReview }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b bg-muted/30 px-3 py-2 sm:px-6">
      <p role="status" className="mr-auto text-xs font-medium tabular-nums">
        <span className="hidden sm:inline">Changements retenus · </span>{review.count} / {review.keys.length}
      </p>
      {review.decide && <>
        <Button type="button" size="sm" variant="outline" className="rounded-md" onClick={() => review.decide?.(review.keys, true)}>
          <CheckCheck aria-hidden="true" /> Tout accepter
        </Button>
        <Button type="button" size="sm" variant="outline" className="rounded-md" onClick={() => review.decide?.(review.keys, false)}>
          <X aria-hidden="true" /> Tout refuser
        </Button>
      </>}
    </div>
  );
}

export function ReviewFooter({ count, disabled, changed, failure, apply, preview, discard }: {
  count: number; disabled: boolean; changed: boolean; failure?: string;
  apply: () => void; preview: () => void; discard: () => void;
}) {
  return (
    <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t bg-muted/40 p-3 sm:px-6 sm:py-4">
      {!count ? (
        <>
          <span className="mr-auto text-xs text-muted-foreground">Aucun changement retenu</span>
          <Button type="button" variant="outline" disabled={disabled} onClick={discard}>
            <X aria-hidden="true" /> Écarter la proposition
          </Button>
        </>
      ) : failure ? (
        <>
          <p role="alert" className="mr-auto max-w-lg text-xs text-destructive">{failure}</p>
          <Button type="button" variant="outline" disabled={disabled} onClick={preview}>Réessayer l’aperçu</Button>
        </>
      ) : (
        <>
          {!changed && <Button type="button" variant="outline" className="rounded-md" disabled={disabled} onClick={preview}>
            <Eye aria-hidden="true" /> Voir sur le canevas
          </Button>}
          <Button type="button" variant="brand" className="rounded-md" disabled={disabled} onClick={apply}>
            <Check aria-hidden="true" /> {changed ? "Vérifier sur le canevas" : "Appliquer"} {!changed && <span>({count})</span>}
          </Button>
        </>
      )}
    </footer>
  );
}
