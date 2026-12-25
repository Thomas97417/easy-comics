import { Columns2, Download, LoaderCircle, ScanEye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import type { ComicPage } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { ComicSurface } from "../comic-surface";
import { ContinuityReview } from "./continuity-review";
import type { Turn } from "./types";
import type { useDirector } from "./use-director";

type Director = ReturnType<typeof useDirector>;

async function download(page: ComicPage, version: string) {
  try {
    const { exportComic } = await import("@/lib/comic/export");
    await exportComic({ title: "Composition " + version, pages: [page] }, page, "png");
  } catch {
    toast.error("Export indisponible", "Impossible de préparer cette version.");
  }
}

export function ComparisonContent({ comparison, verdict }: { comparison: NonNullable<Director["comparison"]>; verdict?: string }) {
  const { before, after, choose, recommended, selected } = comparison;
  return (
    <DialogContent className="flex max-h-[94dvh] flex-col gap-3 p-4 sm:max-w-[min(94vw,1160px)]" aria-describedby={undefined}>
      <DialogTitle>Comparer les compositions</DialogTitle>
      <div className="studio-scroll-area min-h-0 overflow-y-auto">
        {before.map((original, i) => (
          <div key={original.id} className="mb-3 grid grid-cols-2 gap-3">
            {[original, after[i]].map((page, index) => {
              const version = index ? "Après" : "Avant";
              const active = selected === !!index;
              return (
                <div key={version} className={cn("flex min-w-0 flex-col gap-2 rounded-lg border p-2",
                  active ? "border-brand bg-accent/40" : "bg-muted/40")}>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-sm font-semibold">{version}</span>
                    {recommended === !!index && <span className="text-xs text-muted-foreground">· Recommandé</span>}
                    <Button type="button" size="sm" variant="ghost" className="ml-auto"
                      aria-label={`Télécharger en PNG · ${version} · ${page.name}`}
                      onClick={() => void download(page, version)}><Download /> PNG</Button>
                  </div>
                  <button type="button" aria-pressed={active} aria-label={`Choisir ${version} · ${page.name}`}
                    className="flex flex-1 cursor-pointer items-center justify-center" onClick={() => choose(!!index)}>
                    <ComicSurface page={page} previewWidth={900} className="h-auto max-h-[61dvh] w-auto max-w-full object-contain shadow-sm" />
                  </button>
                </div>
              );
            })}
          </div>
        ))}
        {verdict && <p className="text-sm leading-5 text-muted-foreground">{verdict}</p>}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {[false, true].map(value => (
          <DialogClose key={String(value)} render={<Button variant={selected === value ? "brand" : "outline"} />}
            onClick={() => choose(value)}>{value ? "Choisir Après" : "Choisir Avant"}</DialogClose>
        ))}
      </div>
    </DialogContent>
  );
}

export function DirectorReview({ turn, director, disabled, run }: {
  turn: Turn; director?: Director; disabled: boolean; run: (fn: () => Promise<unknown>) => void;
}) {
  const result = turn.direction;
  const error = director?.error ?? result?.error;
  if (!result && !director?.pending && !error) return null;
  const comparison = director?.comparison;
  const busy = director?.pending;
  const Icon = busy ? LoaderCircle : ScanEye;
  return (
    <section className="space-y-2 rounded-lg border bg-muted/25 p-3" aria-label="Direction artistique">
      <div role="status" className="flex items-center gap-1.5 font-semibold">
        <Icon className={cn("size-4 text-primary", busy && "motion-safe:animate-spin")} />
        {busy ? result?.plan ? "Vérification des corrections…" : "Analyse de la composition…" : "Directeur"}
      </div>
      {error && <p role="alert">{error}</p>}
      {error && comparison && <p>Les deux versions restent disponibles. Comparez-les pour choisir votre rendu.</p>}
      {result?.retouchError && <p role="alert">Retouche interrompue. {result.retouchError} Les originaux restent disponibles.</p>}
      {result?.stage === "review" && turn.status === "ready" && director ? (
        <ContinuityReview turn={turn} busy={disabled} run={run} />
      ) : !!result?.issues?.length && (
        <div className="space-y-1 text-xs leading-5">
          <p className="font-medium">Raccords à vérifier sur les dessins</p>
          <ul className="space-y-1">
            {result.issues.map(issue => (
              <li key={issue.image}>
                <strong>Illustration {issue.image}</strong> · {issue.correction}
                {issue.replacement && <span className="block text-muted-foreground">Retouche disponible dans la version Après</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result?.critique && (
        <details open={!result.verdict}>
          <summary className="cursor-pointer text-xs font-medium">Observations</summary>
          <p className="mt-1 whitespace-pre-wrap">{result.critique}</p>
        </details>
      )}
      {result?.verdict && <p className="whitespace-pre-wrap">{result.verdict}</p>}
      {comparison && (
        <Dialog>
          <DialogTrigger render={<Button type="button" variant="outline" size="sm" className="w-full rounded-md" />}>
            <Columns2 /> Comparer avant / après
          </DialogTrigger>
          <ComparisonContent comparison={comparison} verdict={result?.verdict} />
        </Dialog>
      )}
      {comparison && <p className="text-xs text-muted-foreground">Version sélectionnée · {comparison.selected ? "Après" : "Avant"}</p>}
      {result?.appliedAfter !== undefined && <p className="text-xs">Version appliquée · {result.appliedAfter ? "Après" : "Avant"}</p>}
    </section>
  );
}
