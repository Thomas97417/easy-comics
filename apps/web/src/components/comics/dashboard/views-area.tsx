import { dayMs } from "@my-better-t-app/backend/time";
import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceArea, XAxis, YAxis } from "recharts";
import {
  ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent,
} from "@/components/ui/chart";
import type { CreatorReport } from "@/lib/comic/creator-dashboard";
import { formatComicDate, formatComicViews } from "@/lib/comic/format";
import { compactNumber } from "@/lib/format-count";
import { viewFormats, type ViewFormat } from "./view-formats";
import { viewsAreaSize } from "./views-card";

const dayLabel = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const tick = { fill: "var(--muted-foreground)" };
type Props = { timeline: CreatorReport["timeline"]; formats: ViewFormat[]; first: number };

export default function ViewsArea({ timeline, formats, first }: Props) {
  const id = useId();
  const singleDay = first === timeline.length - 1;
  return (
    <ChartContainer config={viewFormats}
      className={`${viewsAreaSize} aspect-auto rounded-md has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring`}>
      <AreaChart accessibilityLayer aria-label="Vues par jour" data={timeline} margin={{ top: 10, right: 6, left: 0 }}>
        <defs>
          {formats.map(key => (
            <linearGradient key={key} id={id + key} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={`var(--color-${key})`} stopOpacity={0.68} />
              <stop offset="95%" stopColor={`var(--color-${key})`} stopOpacity={0.06} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="day" tick={tick} tickLine={false} axisLine={false} tickMargin={9} minTickGap={24}
          interval="preserveStartEnd" tickFormatter={day => dayLabel.format(day * dayMs)} />
        <YAxis width={44} tick={tick} allowDecimals={false} tickLine={false} axisLine={false} tickFormatter={compactNumber.format} />
        {first > 0 && (
          <ReferenceArea x1={timeline[0].day} x2={timeline[first].day} fill="var(--muted)" fillOpacity={0.66} />
        )}
        <ChartTooltip
          cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
          isAnimationActive={false}
          filterNull={false}
          content={({ active, payload }) => {
            const sample: Props["timeline"][number] | undefined = payload[0]?.payload;
            if (!active || !sample) return null;
            const { day, views } = sample;
            const date = formatComicDate(day * dayMs, true);
            if (views === null) return (
              <div role="status" className="rounded-lg border bg-background px-3 py-2.5 text-xs shadow-xl">
                <p className="font-medium">{date}</p>
                <p className="mt-1 text-muted-foreground">Avant le début du suivi</p>
              </div>
            );
            return <ChartTooltipContent active payload={payload}
              className="min-w-44 gap-2 rounded-lg border-border px-3 py-2.5"
              labelFormatter={() => (
                <div className="flex flex-wrap items-center justify-between gap-x-3 border-b pb-2">
                  <span>{date}</span>
                  {formats.length > 1 && <b>{formatComicViews(views)}</b>}
                </div>
              )}
            />;
          }}
        />
        {formats.map(key => (
          <Area key={key} dataKey={key} stackId="views" type="monotone"
            stroke={`var(--color-${key})`} strokeWidth={2} fill={`url(#${id + key})`} fillOpacity={1}
            dot={singleDay ? { r: 4, fill: `var(--color-${key})` } : false}
            activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }} isAnimationActive={false} />
        ))}
        <ChartLegend content={<ChartLegendContent className="gap-5 pt-4 font-medium" />} />
      </AreaChart>
    </ChartContainer>
  );
}
