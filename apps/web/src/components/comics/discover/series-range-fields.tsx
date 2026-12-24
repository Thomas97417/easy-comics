import { validRange } from "@my-better-t-app/backend/series-tags";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { positiveBound } from "@/lib/comic/series-criteria";

export function useSeriesRange(from?: number, to?: number) {
  const [min, setMin] = useState(from?.toString() ?? "");
  const [max, setMax] = useState(to?.toString() ?? "");
  const lower = positiveBound(min);
  const upper = positiveBound(max);
  const error = (min && !lower) || (max && !upper) ? "Saisissez des nombres entiers à partir de 1."
    : !validRange(lower, upper) ? "Le minimum ne peut pas dépasser le maximum." : undefined;
  return { min, max, lower, upper, error, setMin, setMax, reset() { setMin(""); setMax(""); } };
}

export function SeriesRangeFields({ range, pages }: { range: ReturnType<typeof useSeriesRange>; pages?: boolean }) {
  const { min, max, error, setMin, setMax } = range;
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{pages ? "Pages publiques" : "Chapitres publics"}</legend>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-medium text-muted-foreground">{pages ? "Minimum de pages" : "Minimum"}
          <Input inputMode="numeric" placeholder="1" value={min} onChange={event => setMin(event.target.value)}
            aria-invalid={!!error} className="mt-1 h-10 rounded-lg text-base text-foreground md:text-sm" />
        </label>
        <label className="text-xs font-medium text-muted-foreground">{pages ? "Maximum de pages" : "Maximum"}
          <Input inputMode="numeric" placeholder="Sans limite" value={max} onChange={event => setMax(event.target.value)}
            aria-invalid={!!error} className="mt-1 h-10 rounded-lg text-base text-foreground md:text-sm" />
        </label>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
      {pages ? <p className="mt-1.5 text-xs text-muted-foreground">Total de la série en planches, hors webtoons.</p> : (
        <div className="mt-2 flex gap-1.5">
          {[1, 10, 25, 50, 100].map(n => {
            const selected = n === 1 ? max === "1" && (!min || min === "1") : range.lower === n && !max;
            return (
              <Button key={n} type="button" variant={selected ? "secondary" : "outline"} aria-pressed={selected}
                aria-label={n === 1 ? "Un seul chapitre" : `Au moins ${n} chapitres`} className="min-w-0 flex-1 rounded-md px-1"
                onClick={() => { setMin(selected ? "" : String(n)); setMax(n === 1 && !selected ? "1" : ""); }}>
                {n === 1 ? "1 seul" : `${n}+`}
              </Button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}
