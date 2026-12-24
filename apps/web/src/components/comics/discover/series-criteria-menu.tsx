import { hasSeriesCriteria, seriesStatuses, type SeriesCriteria, type SeriesStatus } from "@my-better-t-app/backend/series-tags";
import { Check, SlidersHorizontal, X } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { chapterRangeLabel, pageRangeLabel } from "@/lib/comic/series-criteria";
import { cn } from "@/lib/utils";
import { SeriesRangeFields, useSeriesRange } from "./series-range-fields";

type Props = { value: SeriesCriteria; onChange: (value: SeriesCriteria) => void };

export function SeriesCriteriaMenu({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const active = hasSeriesCriteria(value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label="Filtrer par statut, nombre de chapitres et nombre de pages" title="Statut, chapitres et pages"
        render={<Button type="button" variant="outline" className={cn(
          "h-[2.875rem] gap-2 rounded-lg px-3 text-sm font-semibold @max-[32rem]:gap-1 @max-[32rem]:px-2 @max-[32rem]:text-[13px]",
          active && "border-brand/40 bg-accent text-accent-foreground dark:border-brand/50",
        )} />}
      >
        <SlidersHorizontal aria-hidden="true" className="@max-[22rem]:hidden" />
        Filtres
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} collisionPadding={12} collisionAvoidance={{ side: "shift" }}
        className="max-h-[calc(100dvh-1.5rem)] w-[min(22rem,calc(100vw-1.5rem))] gap-4 overflow-y-auto rounded-xl p-4 text-sm">
        <div className="flex items-center justify-between">
          <PopoverTitle className="text-base font-bold">Filtrer les séries</PopoverTitle>
          <PopoverClose aria-label="Fermer les filtres" render={<Button variant="ghost" size="icon" className="-mr-1 rounded-lg" />}>
            <X aria-hidden="true" />
          </PopoverClose>
        </div>
        <CriteriaForm value={value} onChange={next => { setOpen(false); onChange(next); }} />
      </PopoverContent>
    </Popover>
  );
}

function CriteriaForm({ value, onChange }: Props) {
  const name = useId();
  const [status, setStatus] = useState<SeriesStatus | undefined>(value.releaseStatus);
  const chapters = useSeriesRange(value.minChapters, value.maxChapters);
  const pages = useSeriesRange(value.minPages, value.maxPages);
  const error = chapters.error || pages.error;
  return (
    <form className="space-y-4" onSubmit={event => {
      event.preventDefault();
      if (!error) onChange({
        releaseStatus: status, minChapters: chapters.lower, maxChapters: chapters.upper,
        minPages: pages.lower, maxPages: pages.upper,
      });
    }}>
      <fieldset>
        <legend className="mb-2 font-semibold">Statut</legend>
        <div className="grid grid-cols-2 gap-2">
          {[undefined, ...seriesStatuses].map(option => (
            <label key={option ?? "all"} className={cn(
              "flex min-h-10 cursor-pointer items-center justify-between gap-1 rounded-lg border px-3 text-[13px] font-medium has-focus-visible:ring-2 has-focus-visible:ring-ring",
              status === option ? "border-foreground bg-accent text-accent-foreground" : "hover:bg-muted",
            )}>
              <input type="radio" name={name} className="sr-only" checked={status === option} onChange={() => setStatus(option)} />
              {option ?? "Tous les statuts"}
              {status === option && <Check className="size-4" aria-hidden="true" />}
            </label>
          ))}
        </div>
      </fieldset>
      <SeriesRangeFields range={chapters} />
      <SeriesRangeFields range={pages} pages />
      <div className="flex items-center justify-between gap-2 border-t pt-4">
        <Button type="button" variant="ghost" className="h-10 rounded-lg text-sm" onClick={() => {
          setStatus(undefined); chapters.reset(); pages.reset();
        }}>Réinitialiser</Button>
        <Button type="submit" className="h-10 rounded-lg px-5 text-sm font-semibold" disabled={!!error}>Appliquer</Button>
      </div>
    </form>
  );
}

export function ActiveSeriesCriteria({ value, onChange }: Props) {
  if (!hasSeriesCriteria(value)) return null;
  const { releaseStatus, minChapters, maxChapters, minPages, maxPages } = value;
  const chips = [
    { label: releaseStatus, remaining: { minChapters, maxChapters, minPages, maxPages } },
    { label: chapterRangeLabel(value), remaining: { releaseStatus, minPages, maxPages } },
    { label: pageRangeLabel(value), remaining: { releaseStatus, minChapters, maxChapters } },
  ];
  return (
    <div role="group" aria-label="Filtres actifs" className="mb-4 flex flex-wrap gap-2">
      {chips.map(({ label, remaining }) => (
        label && <Button key={label} type="button" variant="secondary" className="rounded-lg font-semibold"
          aria-label={`Retirer le filtre ${label}`} onClick={() => onChange(remaining)}>
          {label} <X className="size-3.5" aria-hidden="true" />
        </Button>
      ))}
    </div>
  );
}
