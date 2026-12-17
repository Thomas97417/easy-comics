import { Check, Eye, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PlanReview } from "./use-plan-review";

export function Omitted({ label, review, keys }: { label: string; review: PlanReview; keys: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span>{label} · Hors sélection</span>
      {review.decide && (
        <Button type="button" size="sm" variant="link" className="p-0" aria-label={"Rétablir · " + label}
          onClick={() => review.decide?.(keys, true)}>
          Rétablir
        </Button>
      )}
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
          <span className="mr-auto text-xs text-muted-foreground">Aucun élément retenu</span>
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
            <Check aria-hidden="true" /> {changed ? "Vérifier sur le canevas" : "Appliquer au projet"}
          </Button>
        </>
      )}
    </footer>
  );
}
