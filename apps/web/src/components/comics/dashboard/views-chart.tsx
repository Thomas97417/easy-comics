import { useId, useState } from "react";
import { dayMs } from "@my-better-t-app/backend/time";
import { ChartNoAxesCombined } from "lucide-react";
import type { CreatorReport } from "@/lib/comic/creator-dashboard";
import { formatComicDate, formatComicViews } from "@/lib/comic/format";
import { compactNumber } from "@/lib/format-count";

const label = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

function axisStep(peak: number) {
  const base = 10 ** Math.floor(Math.log10(Math.max(1, peak / 4)));
  return [1, 2, 5, 10].find(unit => unit * base * 4 >= peak)! * base;
}

export function ViewsChart({ report: { timeline, since } }: { report: CreatorReport }) {
  const fill = useId();
  const end = timeline.length - 1;
  const [cursor, setCursor] = useState(end);
  const current = timeline[cursor];
  const peak = Math.max(...timeline.map(item => item.views ?? 0));
  const step = axisStep(peak);
  const x = (index: number) => 100 * index / end;
  const y = (views: number) => 100 - 100 * views / (4 * step);
  const points = timeline.flatMap(({ views }, index) => views === null ? [] : [`${x(index)},${y(views)}`]);
  const first = timeline.findIndex(item => item.views !== null);
  const value = current.views === null ? "Indisponible" : formatComicViews(current.views);
  const date = formatComicDate(current.day * dayMs, true);

  return (
    <section aria-label="Évolution des vues" className="rounded-xl border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="comic-type text-2xl sm:text-3xl">Évolution des vues</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Du {formatComicDate(timeline[0].day * dayMs, true)} au {formatComicDate(timeline[end].day * dayMs, true)} · UTC
          </p>
        </div>
        {first >= 0 && <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm tabular-nums">
          <span className="text-muted-foreground">{date}</span><span className="size-2 rounded-full bg-brand" />
          <b>{value}</b>
        </div>}
      </div>
      {first < 0 ? (
        <div className="mt-5 flex flex-col items-center gap-2 rounded-lg bg-muted/50 px-4 py-8 text-center">
          <ChartNoAxesCombined className="size-7 text-primary" aria-hidden="true" />
          <p className="text-sm font-semibold">En attente des premières vues</p>
          <p className="max-w-md text-sm text-muted-foreground">La courbe apparaîtra dès la première vue enregistrée avec le suivi quotidien. Les vues antérieures restent dans les totaux.</p>
        </div>
      ) : <>
        <div className="relative mt-8 mr-3 mb-10 ml-10 h-40 text-xs text-muted-foreground tabular-nums sm:h-52">
          {[0, 1, 2, 3, 4].map(tick => (
            <div key={tick} className="absolute inset-x-0 border-t border-dashed" style={{ top: tick * 25 + "%" }}>
              <span className="absolute right-full -translate-y-1/2 pr-3">{compactNumber.format((4 - tick) * step)}</span>
            </div>
          ))}
          {first > 0 && <div className="absolute inset-y-0 left-0 border-r border-dashed bg-muted/60" style={{ width: x(first) + "%" }} />}
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <defs>
              <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="var(--brand)" stopOpacity="0.26" /><stop offset="1" stopColor="var(--brand)" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <polygon fill={`url(#${fill})`} points={`${x(first)},100 ${points.join(" ")} 100,100`} />
            <polyline fill="none" stroke="var(--brand)" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round"
              vectorEffect="non-scaling-stroke" points={points.join(" ")} />
          </svg>
          {timeline.map((item, i) => {
            const tick = Math.round(i * 6 / end);
            if (Math.round(tick * end / 6) !== i) return null;
            return (
              <span key={item.day} style={{ left: x(i) + "%" }}
                className={`absolute top-full mt-3 whitespace-nowrap ${i === end ? "-translate-x-full" : i ? "-translate-x-1/2" : ""} ${tick % 2 ? "hidden sm:inline" : ""}`}>
                {label.format(item.day * dayMs)}
              </span>
            );
          })}
          <div className="absolute inset-y-0 w-px bg-brand/40" style={{ left: x(cursor) + "%" }} />
          {first === end && cursor !== end && <span className="absolute left-full size-3 -translate-1/2 rounded-full border-2 border-card bg-brand"
            style={{ top: y(timeline[end].views ?? 0) + "%" }} />}
          {current.views !== null && <span className="absolute size-3 -translate-1/2 rounded-full border-2 border-card bg-brand shadow"
            style={{ left: x(cursor) + "%", top: y(current.views) + "%" }} />}
          <input aria-label="Vues par jour" type="range" min="0" max={end} value={cursor} aria-valuetext={date + ", " + value}
            onInput={event => setCursor(Number(event.currentTarget.value))}
            onPointerMove={event => {
              const rect = event.currentTarget.getBoundingClientRect();
              if (rect.width) setCursor(Math.max(0, Math.min(end, Math.round((event.clientX - rect.left) * end / rect.width))));
            }}
            className="peer absolute inset-0 h-full w-full cursor-crosshair opacity-0" />
          <div className="pointer-events-none absolute -inset-2 rounded-md peer-focus-visible:ring-2 peer-focus-visible:ring-ring" />
        </div>
        {first > 0 && since !== undefined && (
          <p className="mt-2 text-xs text-muted-foreground">Suivi quotidien depuis le {formatComicDate(since * dayMs)}. La zone grisée précède le début du suivi.</p>
        )}
      </>}
    </section>
  );
}
