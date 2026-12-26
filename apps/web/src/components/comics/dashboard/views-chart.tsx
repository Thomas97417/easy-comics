import { dayMs } from "@my-better-t-app/backend/time";
import { ChartNoAxesCombined } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CreatorReport } from "@/lib/comic/creator-dashboard";
import { formatComicDate } from "@/lib/comic/format";
import { attachSiteScrollbars } from "@/lib/site-scrollbars";
import { viewFormats, type ViewFormat } from "./view-formats";

const ViewsArea = lazy(() => import("./views-area"));
const options = [
  { value: "all", label: "Tous les formats" },
  { value: "comics", label: viewFormats.comics.label },
  { value: "webtoons", label: viewFormats.webtoons.label },
] as const;

export function ViewsChart({ report }: { report: CreatorReport }) {
  const { timeline, since, chapters } = report;
  const first = timeline.findIndex(day => day.views !== null);
  const [choice, setChoice] = useState<ViewFormat | "all">("all");
  const available: ViewFormat[] = [];
  if (chapters.some(chapter => !chapter.webtoon)) available.push("comics");
  if (chapters.some(chapter => chapter.webtoon)) available.push("webtoons");
  const formats = available.length > 1 && choice !== "all" ? [choice] : available;

  return (
    <section aria-label="Évolution des vues">
      <Card className="gap-0 rounded-xl border py-0 ring-0">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:px-6 sm:pt-5 sm:[.border-b]:pb-5">
          <div>
            <h2 className="comic-type text-2xl sm:text-3xl">Évolution des vues</h2>
            <CardDescription className="mt-1 leading-5">
              Du {formatComicDate(timeline[0].day * dayMs, true)} au {formatComicDate(timeline[timeline.length - 1].day * dayMs, true)} · UTC
            </CardDescription>
          </div>
          {first >= 0 && available.length > 1 && (
            <Select items={options} value={choice} onValueChange={value => { if (value) setChoice(value); }}>
              <SelectTrigger aria-label="Format des publications" className="w-full rounded-lg px-3 text-sm data-[size=default]:h-10 sm:w-46">
                <SelectValue />
              </SelectTrigger>
              <SelectContent ref={attachSiteScrollbars} alignItemWithTrigger={false} align="end" className="rounded-lg border p-1">
                {options.map(({ value, label }) => (
                  <SelectItem key={value} value={value} className="rounded-md text-sm data-selected:text-primary">{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </CardHeader>
        <CardContent className="min-w-0 p-4 sm:p-6">
          {first < 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-lg bg-muted/50 px-4 py-8 text-center">
              <ChartNoAxesCombined className="size-7 text-primary" aria-hidden="true" />
              <p className="text-sm font-semibold">En attente des premières vues</p>
              <p className="max-w-md text-sm text-muted-foreground">La courbe apparaîtra dès la première vue enregistrée avec le suivi quotidien. Les vues antérieures restent dans les totaux.</p>
            </div>
          ) : (
            <Suspense fallback={<div role="status" className="grid h-64 place-items-center text-muted-foreground">Chargement du graphique…</div>}>
              <ViewsArea key={timeline.length + formats.join()} timeline={timeline} formats={formats} first={first} />
            </Suspense>
          )}
          {first > 0 && since !== undefined && (
            <p className="mt-4 text-xs text-muted-foreground">Suivi quotidien depuis le {formatComicDate(since * dayMs)}. La zone grisée précède le début du suivi.</p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
