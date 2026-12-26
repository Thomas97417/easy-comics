import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { CompactCount } from "@/components/compact-count";
import { Button } from "@/components/ui/button";
import { type CreatorReport, type Ranking, rankByViews, rate } from "@/lib/comic/creator-dashboard";
import { formatComicViews } from "@/lib/comic/format";

function TopList({ title, items, lifetime }: { title: string; items: Ranking[]; lifetime: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const ranked = rankByViews(items, lifetime);
  const views = (item: Ranking) => lifetime ? item.allTime : item.totals.views;
  return (
    <section className="min-w-0 rounded-xl border bg-card p-4 sm:p-5" aria-label={title}>
      <div className="flex items-center justify-between gap-2 border-b pb-3">
        <h3 className="comic-type text-2xl">{title}</h3>
        <span className="text-xs text-muted-foreground">{lifetime ? "Vues cumulées" : "Vues · Fin de lecture"}</span>
      </div>
      {ranked.length ? <ol className="divide-y">
        {ranked.slice(0, expanded ? undefined : 5).map((item, i) => (
          <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3">
            <span aria-hidden="true" className="comic-type text-xl text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
            <div className="min-w-0 text-sm">
              <Link to={item.series ? "/series/$seriesId" : "/publications/$publicationId"}
                params={{ seriesId: item.id, publicationId: item.id }} className="font-semibold wrap-anywhere hover:text-primary hover:underline">
                {item.title}
              </Link>
              {item.detail && <p className="text-xs text-muted-foreground wrap-anywhere">{item.detail}</p>}
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-brand" style={{ width: views(item) * 100 / views(ranked[0]) + "%" }} />
              </div>
            </div>
            <div className="text-right text-sm font-semibold tabular-nums">
              <CompactCount count={views(item)} title={formatComicViews(views(item))} />
              {!lifetime && <p className="text-xs font-normal text-muted-foreground">{rate(item.totals.finished, item.totals.started)}</p>}
            </div>
          </li>
        ))}
      </ol> : <p className="py-6 text-sm text-muted-foreground">Aucune vue à classer.</p>}
      {ranked.length > 5 && <Button variant="ghost" size="sm" className="mt-2 rounded-md" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? "Réduire" : `Tout voir (${ranked.length})`}</Button>}
    </section>
  );
}

export function Rankings({ report }: { report: CreatorReport }) {
  const [choice, setChoice] = useState<boolean>();
  const lifetime = choice ?? (!report.totals.views && !!report.allTime);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="comic-type text-3xl">Classement par vues</h2>
        <div className="flex gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Période du classement">
          {[false, true].map(value => (
            <Button key={String(value)} variant="ghost" aria-pressed={lifetime === value} onClick={() => setChoice(value)}
              className="rounded-md font-semibold text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm">
              {value ? "Depuis publication" : "Sur la période"}
            </Button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <TopList title="Séries" items={report.series} lifetime={lifetime} />
        <TopList title="Chapitres" items={report.chapters} lifetime={lifetime} />
      </div>
    </section>
  );
}
