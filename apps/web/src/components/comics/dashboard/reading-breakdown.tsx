import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { rate, type ChapterReport } from "@/lib/comic/creator-dashboard";
import { fullNumber } from "@/lib/format-count";
import { attachSiteScrollbars } from "@/lib/site-scrollbars";

function StopPages({ chapter }: { chapter: ChapterReport }) {
  const [all, setAll] = useState(false);
  const { totals, stopCount, webtoon } = chapter;
  const rows = totals.stops.map((count, index) => ({ count, page: index + 1 }))
    .filter(item => item.count > 0).sort((a, b) => b.count - a.count || a.page - b.page);
  const pending = Math.max(0, totals.started - totals.finished - stopCount);

  return (
    <div className="space-y-3">
      <h3 className="font-semibold">Où les lecteurs s’arrêtent-ils ?</h3>
      <p className="text-sm leading-5 text-muted-foreground">
        {fullNumber.format(stopCount)} arrêt{stopCount > 1 && "s"} après 24 h
        {pending > 0 && ` · ${fullNumber.format(pending)} lecture${pending > 1 ? "s" : ""} encore en cours`}
      </p>
      {rows.length ? <>
        <Table className="table-fixed text-sm tabular-nums">
          <TableHeader>
            <TableRow>
              <TableHead className="w-24 pl-0 text-xs">{webtoon ? "Tranche" : "Page"}</TableHead>
              <TableHead className="text-xs">Part des arrêts</TableHead>
              <TableHead className="w-16 pr-0 text-right text-xs">Arrêts</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, all ? undefined : 5).map(({ page, count }) => (
              <TableRow key={page}>
                <TableCell className="py-3 pl-0 font-medium">{webtoon ? "Tranche" : "Page"} {page}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-brand" style={{ width: 100 * count / stopCount + "%" }} />
                    </div>
                    <span className="w-14 text-right text-xs">{rate(count, stopCount)}</span>
                  </div>
                </TableCell>
                <TableCell className="pr-0 text-right font-semibold">{fullNumber.format(count)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {rows.length > 5 && <Button variant="ghost" size="sm" className="rounded-md" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Réduire" : `Voir les ${rows.length} ${webtoon ? "tranches" : "pages"}`}
        </Button>}
      </> : <p className="rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground">
        {pending ? "Les arrêts apparaîtront après la fin de la fenêtre de lecture." : "Aucun arrêt enregistré sur la période."}
      </p>}
      <p className="text-xs leading-5 text-muted-foreground">
        Un arrêt indique la {webtoon ? "tranche du webtoon" : "page"} la plus avancée affichée sans atteindre la fin du chapitre en 24 h.
        Les positions correspondent à la version lue.
      </p>
    </div>
  );
}

export function ReadingBreakdown({ chapters }: { chapters: ChapterReport[] }) {
  const [selected, setSelected] = useState<string>();
  const sorted = [...chapters].sort((a, b) => b.stopCount - a.stopCount || b.totals.views - a.totals.views || b.allTime - a.allTime);
  const chapter = sorted.find(item => item.id === selected) ?? sorted[0];
  const items = sorted.map(item => ({
    value: item.id, label: [item.detail, item.title].filter(Boolean).join(" · "),
  }));
  const { started, finished, eligible, continued } = chapter.totals;
  return (
    <section className="min-w-0 space-y-5 rounded-xl border bg-card p-4 sm:p-6" aria-label="Parcours de lecture">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="comic-type text-2xl sm:text-3xl">Parcours de lecture</h2>
        <Select items={items} value={chapter.id} onValueChange={next => { if (next) setSelected(next); }}>
          <SelectTrigger aria-label="Chapitre à analyser" className="w-full min-w-0 rounded-lg text-left text-sm data-[size=default]:h-10 sm:max-w-sm">
            <SelectValue className="min-w-0 truncate" />
          </SelectTrigger>
          <SelectContent ref={attachSiteScrollbars} alignItemWithTrigger={false}
            className="max-h-[min(20rem,var(--available-height))] max-w-[calc(100vw-2.5rem)] overscroll-contain rounded-lg border p-1 shadow-lg sm:max-w-md">
            {items.map(({ value, label }) => <SelectItem key={value} value={value}
              className="cursor-pointer rounded-md text-sm whitespace-normal wrap-anywhere data-selected:text-primary">{label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-6 lg:grid-cols-[2fr_3fr] lg:gap-10">
        <div className="space-y-4 border-b pb-5 lg:border-r lg:border-b-0 lg:pr-8 lg:pb-0">
          <h3 className="font-semibold wrap-anywhere">{chapter.title}</h3>
          <dl className="space-y-4">
            {([
              ["Lectures commencées", started, started],
              ["Fin du chapitre atteinte", finished, started],
              ["Chapitre suivant ouvert", continued, eligible],
            ] as const).map(([title, value, base]) => (
              <div key={title} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
                  <dt>{title}</dt>
                  <dd className="font-semibold tabular-nums">{fullNumber.format(value)}
                    <span className="ml-2 text-muted-foreground">{rate(value, base)}</span>
                  </dd>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: (base ? 100 * value / base : 0) + "%" }} />
                </div>
              </div>
            ))}
          </dl>
          <p className="text-xs leading-5 text-muted-foreground">{eligible
            ? `Le taux de passage se base sur ${fullNumber.format(eligible)} fin${eligible > 1 ? "s" : ""} de lecture avec un chapitre suivant disponible.`
            : "Aucune lecture terminée avec une suite disponible sur cette période."}</p>
        </div>
        <StopPages key={chapter.id} chapter={chapter} />
      </div>
    </section>
  );
}
