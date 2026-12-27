import { AlertCircle, LoaderCircle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const comicWidth = "mx-auto w-full max-w-[90rem] px-5 sm:px-8 lg:px-[min(5.55vw,5rem)]";
export const comicHeadline = "comic-type print-title";
export const comicButton = "h-10 gap-2 rounded-md px-4 text-sm font-semibold";
export const collectionNavButton = cn(buttonVariants({ variant: "outline" }), "h-10 gap-2 rounded-lg text-sm font-semibold");
export const collectionCreateButton = "mr-0.5 mb-0.5 h-9 rounded-lg px-3 text-[13px] font-bold shadow-[2px_2px_0_var(--foreground)] @max-[24rem]/toolbar:px-2 pointer-coarse:h-11";

export function ComicCollectionPage({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main className="print-panel">
      <div className={cn(comicWidth, className)}>{children}</div>
    </main>
  );
}

export function ComicCollectionHeader({ title, children, actionsClassName }: {
  title: string;
  children: ReactNode;
  actionsClassName?: string;
}) {
  return (
    <header className="@container/toolbar">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 @max-[20rem]/toolbar:-mx-2 @min-[30rem]/toolbar:pb-6">
        <h1 className="comic-type flex items-center gap-2 text-[clamp(1.25rem,4cqw,2.25rem)] @max-[20rem]/toolbar:text-[1.125rem] @min-[26rem]/toolbar:gap-3 @min-[30rem]/toolbar:text-[clamp(1.65rem,4cqw,2.25rem)]">
          <img alt="" src="/trame.svg" className="hidden w-[0.94em] @min-[25rem]/toolbar:block" />
          {title}
        </h1>
        <div className={cn("ml-auto flex flex-wrap items-center justify-end gap-1 @min-[30rem]/toolbar:gap-3", actionsClassName)}>
          {children}
        </div>
      </div>
    </header>
  );
}

export function ComicPageIntro({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="print-panel border-b">
      <div className={cn(comicWidth, "flex flex-wrap items-end justify-between gap-5 py-9 sm:py-12")}>
        <div className="min-w-0 max-w-3xl space-y-3">
          <h1 className={cn(comicHeadline, "text-[clamp(2.5rem,8vw,5.25rem)] wrap-anywhere")}>
            {title}<span className="text-brand">.</span>
          </h1>
          {children}
        </div>
        {actions}
      </div>
    </header>
  );
}

export function ComicEmpty({ icon: Icon, title, detail, action }: { icon: LucideIcon; title: string; detail?: string; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-lg border bg-muted/40 p-7 text-center sm:px-10 sm:py-12">
      <span className="grid size-12 place-items-center rounded-full bg-accent text-primary">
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
    <div role="status" className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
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
