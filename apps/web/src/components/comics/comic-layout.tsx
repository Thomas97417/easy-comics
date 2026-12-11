import { AlertCircle, LoaderCircle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const comicWidth = "mx-auto w-full max-w-[76rem] px-4 sm:px-8 lg:px-10";
export const comicHeadline = "font-['Barlow_Condensed',sans-serif] leading-[0.93] font-black italic tracking-tight";
export const comicButton = "h-10 gap-2 rounded-lg px-3.5 text-sm font-bold";

export function ComicPageIntro({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="border-b bg-muted/55">
      <div className={cn(comicWidth, "flex flex-wrap items-end justify-between gap-5 py-9 sm:py-12")}>
        <div className="min-w-0 max-w-3xl space-y-3">
          <h1 className={cn(comicHeadline, "text-5xl wrap-break-word sm:text-7xl")}>{title}</h1>
          {children}
        </div>
        {actions}
      </div>
    </header>
  );
}

export function ComicEmpty({ icon: Icon, title, detail, action }: { icon: LucideIcon; title: string; detail?: string; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed bg-card p-7 text-center sm:px-10 sm:py-12">
      <span className="grid size-12 place-items-center rounded-xl bg-muted text-primary">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <h2 className="mt-1 text-lg font-bold">{title}</h2>
      {detail && <p className="max-w-md text-sm leading-6 text-muted-foreground">{detail}</p>}
      {action}
    </div>
  );
}

export function ComicLoading({ label = "Chargement…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 rounded-2xl border bg-card p-8 text-sm text-muted-foreground">
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> {label}
    </div>
  );
}

export function ComicMissing({ title }: { title: string }) {
  return <main className={cn(comicWidth, "py-12")}><ComicEmpty icon={AlertCircle} title={title} /></main>;
}

type PaginationStatus = "LoadingFirstPage" | "CanLoadMore" | "LoadingMore" | "Exhausted";

export function ComicLoadMore({ status, onMore }: { status: PaginationStatus; onMore: () => void }) {
  if (status === "Exhausted" || status === "LoadingFirstPage") return null;
  return (
    <Button
      type="button" variant="outline" disabled={status === "LoadingMore"}
      className={cn(comicButton, "mx-auto mt-5 flex")}
      onClick={onMore}
    >
      {status === "LoadingMore" ? "Chargement…" : "Afficher la suite"}
    </Button>
  );
}
