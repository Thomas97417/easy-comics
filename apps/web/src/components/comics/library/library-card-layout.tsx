import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { PortraitCover, PortraitTitle } from "../publication-portrait";
import { LibraryButton } from "./library-button";

type CardItem = {
  seriesId?: Id<"series">;
  title: string;
  cover: string | null;
  webtoon?: boolean;
};
type CardProps = { item: CardItem; list: boolean; children: ReactNode };

const cornerButton = "absolute top-2 right-2 size-8 rounded-lg border-white/25 bg-black/70 text-white backdrop-blur-sm hover:bg-black hover:text-white pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 dark:border-white/25 dark:hover:bg-black";
export const libraryLink = "group flex min-w-0 flex-1 rounded-xl focus-visible:outline-offset-4";
export const libraryGrid = "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] sm:gap-x-5 sm:gap-y-8";

export function LibraryCard({ item: { seriesId, title }, list, children }: CardProps) {
  return (
    <li className={cn("@container relative flex min-w-0", list
      ? "items-center gap-2 rounded-xl border bg-card p-3 hover:border-primary/40 focus-within:border-ring sm:gap-4 sm:pr-4"
      : "flex-col text-center")}>
      {children}
      {seriesId && <LibraryButton seriesId={seriesId} title={title} compact className={list ? undefined : cornerButton} />}
    </li>
  );
}

export function LibraryCardTitle({ title, list }: { title: string; list: boolean }) {
  return list
    ? <h3 className="comic-type line-clamp-2 text-lg wrap-anywhere group-hover:text-primary sm:text-2xl">{title}</h3>
    : <PortraitTitle title={title} />;
}

export function LibraryCardBody({ item, list, series, news, children }: CardProps & { series?: boolean; news?: string }) {
  return (
    <div className={cn("group relative flex min-w-0 flex-1", list ? "items-center gap-3 sm:gap-5" : "flex-col")}>
      <PortraitCover cover={item.cover} series={series} webtoon={!list && !news && item.webtoon} zoomOnHover={list}
        className={list ? "w-16 shrink-0 rounded-lg sm:w-20" : undefined} />
      {!list && news && (
        <span title={news} className="absolute top-2 left-2 rounded bg-brand px-2 py-1 text-[10px] font-bold tracking-wide text-brand-foreground uppercase">
          Nouveau
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
