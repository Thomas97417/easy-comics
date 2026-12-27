import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ReportSummary } from "./report-summary";
import { ViewsCard, viewsAreaSize } from "./views-card";

const placeholders = "[&_[data-slot=skeleton]]:bg-foreground/10 motion-reduce:[&_[data-slot=skeleton]]:animate-none";

export function ReportSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Chargement des statistiques…</span>
      <div aria-hidden="true" className={cn("min-w-0 space-y-5 sm:space-y-7", placeholders)}>
        <ReportSummary />
        <ViewsCard
          range={<Skeleton className="h-3 w-48 max-w-full rounded-sm" />}
          filter={<Skeleton className="hidden h-10 w-46 rounded-lg sm:block" />}
        >
          <ViewsAreaSkeleton />
        </ViewsCard>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="comic-type text-3xl">Classement par vues</div>
            <Skeleton className="h-10 w-58 max-w-full rounded-lg" />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <RankingSkeleton title="Séries" />
            <RankingSkeleton title="Chapitres" />
          </div>
        </div>
        <ReadingSkeleton />
        <div className="rounded-xl border p-4 sm:p-5">
          <Skeleton className="h-5 w-72 max-w-full rounded-sm" />
        </div>
      </div>
    </div>
  );
}

export function ViewsAreaSkeleton() {
  return (
    <div role="status" className={cn(viewsAreaSize, "flex flex-col gap-3 pt-2", placeholders)}>
      <span className="sr-only">Chargement du graphique…</span>
      <div className="flex flex-1 gap-3">
        <div className="flex w-8 flex-col justify-between">
          {[0, 1, 2, 3, 4].map(tick => <Skeleton key={tick} className="h-2.5 rounded-sm" />)}
        </div>
        <Skeleton className="flex-1 rounded-md" />
      </div>
      <div className="flex justify-between pl-11">
        {[0, 1, 2, 3, 4].map(tick => <Skeleton key={tick} className="h-2.5 w-7 rounded-sm sm:w-12" />)}
      </div>
      <div className="flex justify-center gap-5 pt-1">
        <Skeleton className="h-3 w-24 rounded-sm" />
        <Skeleton className="h-3 w-20 rounded-sm" />
      </div>
    </div>
  );
}

function RankingSkeleton({ title }: { title: string }) {
  return (
    <div className="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 border-b pb-3">
        <div className="comic-type text-2xl">{title}</div>
        <Skeleton className="h-3 w-28 rounded-sm" />
      </div>
      <div className="divide-y">
        {["w-3/5", "w-2/5", "w-1/2", "w-2/3", "w-1/3"].map(width => (
          <div key={width} className="flex items-center gap-3 py-3">
            <Skeleton className="size-5 rounded-sm" />
            <div className="flex-1 space-y-3">
              <Skeleton className={cn("h-4 rounded-sm", width)} />
              <Skeleton className="h-1 rounded-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="ml-auto h-4 w-8 rounded-sm" />
              <Skeleton className="h-3 w-12 rounded-sm" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReadingSkeleton() {
  return (
    <div className="space-y-5 rounded-xl border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="comic-type text-2xl sm:text-3xl">Parcours de lecture</div>
        <Skeleton className="h-10 w-full rounded-lg sm:max-w-sm" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[2fr_3fr] lg:gap-10">
        <div className="space-y-4 border-b pb-5 lg:border-r lg:border-b-0 lg:pr-8 lg:pb-0">
          <Skeleton className="h-6 w-2/3 rounded-sm" />
          {[0, 1, 2].map(step => (
            <div key={step} className="space-y-2">
              <div className="flex justify-between">
                <Skeleton className="h-5 w-1/2 rounded-sm" />
                <Skeleton className="h-5 w-16 rounded-sm" />
              </div>
              <Skeleton className="h-2 rounded-full" />
            </div>
          ))}
          <Skeleton className="h-3 w-4/5 rounded-sm" />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-6 w-1/2 rounded-sm" />
          <Skeleton className="h-4 w-2/3 rounded-sm" />
          {[0, 1, 2].map(row => (
            <div key={row} className="flex items-center gap-6 border-t pt-3">
              <Skeleton className="h-4 w-14 rounded-sm" />
              <Skeleton className="h-2 flex-1 rounded-full" />
              <Skeleton className="h-4 w-8 rounded-sm" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
