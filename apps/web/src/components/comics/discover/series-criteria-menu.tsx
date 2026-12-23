import { hasSeriesCriteria, seriesStatuses, validChapterRange, type SeriesCriteria, type SeriesStatus } from "@my-better-t-app/backend/series-tags";
import { Check, SlidersHorizontal, X } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverClose, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { chapterBound, chapterRangeLabel } from "@/lib/comic/series-criteria";
import { cn } from "@/lib/utils";

type Props = { value: SeriesCriteria; onChange: (value: SeriesCriteria) => void };

export function SeriesCriteriaMenu({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const active = hasSeriesCriteria(value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label="Filtrer par statut et nombre de chapitres"
        render={<Button type="button" variant="outline" className={cn(
          "h-[2.875rem] gap-2 rounded-lg px-3 text-sm font-semibold @max-[32rem]:gap-1 @max-[32rem]:px-2 @max-[32rem]:text-[13px]",
          active && "border-brand/40 bg-accent text-accent-foreground dark:border-brand/50",
        )} />}
      >
        <SlidersHorizontal aria-hidden="true" className="@max-[22rem]:hidden" />
        Filtres
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} collisionPadding={12}
        className="max-h-[min(90dvh,var(--available-height))] w-[min(22rem,calc(100vw-1.5rem))] gap-4 overflow-y-auto rounded-xl p-4 text-sm">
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
  const [min, setMin] = useState(value.minChapters?.toString() ?? "");
  const [max, setMax] = useState(value.maxChapters?.toString() ?? "");
  const minChapters = chapterBound(min);
  const maxChapters = chapterBound(max);
  const error = (min && !minChapters) || (max && !maxChapters) ? "Saisissez des nombres entiers à partir de 1."
    : !validChapterRange({ minChapters, maxChapters }) ? "Le minimum ne peut pas dépasser le maximum." : undefined;
  return (
    <form className="space-y-5" onSubmit={event => {
      event.preventDefault();
      if (!error) onChange({ releaseStatus: status, minChapters, maxChapters });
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
      <fieldset>
        <legend className="mb-2 font-semibold">Chapitres publics</legend>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-medium text-muted-foreground">Minimum
            <Input inputMode="numeric" placeholder="1" value={min} onChange={event => setMin(event.target.value)}
              aria-invalid={!!error} className="mt-1 h-10 rounded-lg text-base text-foreground md:text-sm" />
          </label>
          <label className="text-xs font-medium text-muted-foreground">Maximum
            <Input inputMode="numeric" placeholder="Sans limite" value={max} onChange={event => setMax(event.target.value)}
              aria-invalid={!!error} className="mt-1 h-10 rounded-lg text-base text-foreground md:text-sm" />
          </label>
        </div>
        {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
        <div className="mt-2 flex gap-1.5">
          {[1, 10, 25, 50, 100].map(n => {
            const selected = n === 1 ? max === "1" && (!min || min === "1") : minChapters === n && !max;
            return (
              <Button key={n} type="button" variant={selected ? "secondary" : "outline"} aria-pressed={selected}
                aria-label={n === 1 ? "Un seul chapitre" : `Au moins ${n} chapitres`} className="min-w-0 flex-1 rounded-md px-1"
                onClick={() => { setMin(selected ? "" : String(n)); setMax(n === 1 && !selected ? "1" : ""); }}>
                {n === 1 ? "1 seul" : `${n}+`}
              </Button>
            );
          })}
        </div>
      </fieldset>
      <div className="flex items-center justify-between gap-2 border-t pt-4">
        <Button type="button" variant="ghost" className="h-10 rounded-lg text-sm" onClick={() => {
          setStatus(undefined); setMin(""); setMax("");
        }}>Réinitialiser</Button>
        <Button type="submit" className="h-10 rounded-lg px-5 text-sm font-semibold" disabled={!!error}>Appliquer</Button>
      </div>
    </form>
  );
}

export function ActiveSeriesCriteria({ value, onChange }: Props) {
  if (!hasSeriesCriteria(value)) return null;
  const { releaseStatus, minChapters, maxChapters } = value;
  const chips = [
    { label: releaseStatus, remaining: { minChapters, maxChapters } },
    { label: chapterRangeLabel(value), remaining: { releaseStatus } },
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
