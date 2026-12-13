import { Check, CircleAlert, EyeOff } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { ComicPage } from "@/lib/comic/model";
import { IconButton } from "../studio-controls";
import type { ProposalReview } from "./types";

export function Review({ review, page, before, after }: {
  review: ProposalReview;
  page: ComicPage;
  before: ReactNode;
  after: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label="Aperçu de la proposition"
      className="absolute inset-0 z-10 flex min-w-0 items-center gap-1 border-b bg-background px-2.5 sm:gap-2 sm:px-6"
    >
      {before}
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-xs font-semibold text-foreground sm:text-sm">Aperçu de la proposition</h2>
        <div className="flex min-w-0 items-center gap-1 text-[11px] leading-4 text-muted-foreground">
          <span className="min-w-0 shrink truncate" title={page.name}>{page.name}</span>
          {review.changed && (
            <span
              role="status"
              title="Projet modifié ou rouvert. Vérifiez le résultat sur votre version actuelle."
              className="inline-flex min-w-0 items-center gap-1"
            >
              <CircleAlert aria-hidden="true" className="size-3 shrink-0 text-brand" />
              <span className="sr-only sm:not-sr-only sm:truncate">Projet modifié ou rouvert</span>
            </span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
        <Button type="button" size="sm" variant="brand" className="rounded-md px-2 font-semibold sm:px-3" onClick={() => review.apply(page.id)}>
          <Check aria-hidden="true" /> Appliquer
        </Button>
        <IconButton label="Masquer les modifications" onClick={review.hide}>
          <EyeOff aria-hidden="true" />
        </IconButton>
        {after}
      </div>
    </div>
  );
}
