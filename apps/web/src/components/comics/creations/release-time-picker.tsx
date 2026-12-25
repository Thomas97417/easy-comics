import { CalendarDays, ChevronDown, Clock3 } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ReleaseTime } from "@/lib/comic/release-time";
import { attachSiteScrollbars } from "@/lib/site-scrollbars";
import { cn } from "@/lib/utils";
import { creationInput } from "./creation-ui";

const ReleaseDateCalendar = lazy(() => import("./release-date-calendar"));

function clockOptions(count: number) {
  return Array.from({ length: count }, (_, value) => ({ value, label: String(value).padStart(2, "0") }));
}

const hours = clockOptions(24);
const minutes = clockOptions(60);

function TimeSelect({ label, items, value, onChange, disabled }: {
  label: string; items: typeof hours; value?: number; onChange: (value: number) => void; disabled: boolean;
}) {
  return (
    <Select items={items} value={value ?? null} disabled={disabled} onValueChange={next => { if (next !== null) onChange(next); }}>
      <SelectTrigger aria-label={label} className={cn(
        creationInput, "w-full cursor-pointer gap-1 px-2.5 text-sm font-semibold tabular-nums data-[size=default]:h-11",
      )}>
        <SelectValue placeholder="HH" />
      </SelectTrigger>
      <SelectContent ref={attachSiteScrollbars} alignItemWithTrigger={false}
        className="max-h-[min(14rem,var(--available-height))] min-w-20 overscroll-contain rounded-lg border p-1 shadow-lg">
        {items.map(item => (
          <SelectItem key={item.value} value={item.value} className="cursor-pointer rounded-md text-sm font-medium tabular-nums data-selected:text-primary">
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ReleaseTimePicker({ time, onChange, disabled }: {
  time: ReleaseTime; onChange: (value: ReleaseTime) => void; disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const date = time.day?.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  return (
    <div className="@container/release space-y-2.5">
      <div className="grid grid-cols-1 gap-3 @min-[22rem]/release:grid-cols-[minmax(0,1fr)_10rem]">
        <div className="grid gap-2">
          <span className="font-bold">Date</span>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger disabled={disabled} aria-label={date ? `Date de sortie, ${date}` : "Choisir une date"}
              render={<Button type="button" variant="outline" className={cn(
                creationInput, "h-11 w-full cursor-pointer justify-start gap-2 px-2.5 text-sm font-medium",
                !date && "text-muted-foreground",
              )} />}>
              <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />
              {date ?? "Choisir une date"}
              <ChevronDown className="ml-auto size-4 text-muted-foreground" aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={6} collisionPadding={12} aria-label="Date de sortie"
              ref={attachSiteScrollbars} className="max-h-(--available-height) w-fit gap-0 overflow-y-auto overscroll-contain rounded-xl border p-0 shadow-lg">
              <Suspense fallback={<div role="status" className="grid h-96 w-[min(18rem,calc(100vw-2rem))] place-items-center">Chargement du calendrier…</div>}>
                <ReleaseDateCalendar day={time.day} onSelect={day => { onChange({ ...time, day }); setOpen(false); }} />
              </Suspense>
            </PopoverContent>
          </Popover>
        </div>
        <div className="grid gap-2">
          <span className="font-bold">Heure</span>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
            <TimeSelect label="Heures" items={hours} disabled={disabled} value={time.hour} onChange={hour => onChange({ ...time, hour })} />
            <span className="font-bold text-muted-foreground" aria-hidden="true">:</span>
            <TimeSelect label="Minutes" items={minutes} disabled={disabled} value={time.minute} onChange={minute => onChange({ ...time, minute })} />
          </div>
        </div>
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Clock3 className="size-3.5" aria-hidden="true" />
        Heure locale · {Intl.DateTimeFormat().resolvedOptions().timeZone}
      </p>
    </div>
  );
}
