import { Check, CircleAlert, ListChecks, ScanEye } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { ComicPage } from "@/lib/comic/model";
import type { ProposalReview } from "./types";

export function Review({ review, page, before }: {
  review: ProposalReview;
  page: ComicPage;
  before: ReactNode;
}) {
  const check = review.checks?.get(page.id);
  const count = check?.adjusted.length ?? 0;
  const warning = check?.warnings.length;
  const report = check && [
    ...check.adjusted.map(label => "Placement ajusté pour " + label),
    ...check.warnings.map(label => "À vérifier · " + label),
  ].join("\n");
  return (
    <div className="absolute inset-0 flex min-w-0 items-center gap-1 sm:gap-2">
      {before}
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-xs font-semibold text-foreground sm:text-sm">
          {review.comparing ? "Analyse du Directeur…" : review.comparison ? "Mode Directeur" : "Aperçu de la proposition"}
        </h2>
        <div className="flex min-w-0 items-center gap-1 text-[11px] leading-4 text-muted-foreground">
          <span className="min-w-0 shrink truncate" title={page.name}>{page.name}</span>
          {check && (
            <span role="status" title={report || "Contrôle des masques, du contraste et des chevauchements"}
              className="inline-flex min-w-0 items-center gap-1">
              {warning ? <CircleAlert aria-hidden="true" className="size-3 shrink-0 text-brand" /> :
                <ScanEye aria-hidden="true" className="size-3 shrink-0" />}
              <span className="truncate">
                {warning ? "Rendu à vérifier" : count ? `Rendu vérifié · ${count} ajustement${count > 1 ? "s" : ""}` : "Rendu vérifié"}
              </span>
              {report && <span className="sr-only">{report}</span>}
            </span>
          )}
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
      {review.comparison && (
        <div className="flex rounded-lg bg-muted p-0.5" role="group" aria-label="Comparer sur le canevas">
          {[false, true].map(after => <Button key={String(after)} size="sm" type="button"
            variant={review.comparison!.selected === after ? "outline" : "ghost"}
            className="rounded-md px-2" aria-pressed={review.comparison!.selected === after}
            onClick={() => review.comparison!.choose(after)}>{after ? "Après" : "Avant"}</Button>)}
        </div>
      )}
      {review.inspect && !review.comparing && (
        <Button type="button" variant="outline" size="sm" className="rounded-md" onClick={review.inspect} aria-label="Examiner les changements">
          <ListChecks aria-hidden="true" /> <span className="hidden sm:inline">Examiner</span>
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        variant="brand"
        disabled={review.comparing}
        className="me-[3px] mb-[3px] h-[calc(--spacing(8)-3px)] rounded-md px-2 font-semibold sm:px-3"
        onClick={() => review.apply(page.id)}
      >
        <Check aria-hidden="true" /> Appliquer
      </Button>
    </div>
  );
}
