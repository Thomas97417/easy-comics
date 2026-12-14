import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { PublicationCardData } from "./comic-cards";

type ChapterLinkProps = {
  chapter: Pick<PublicationCardData, "_id" | "title" | "series">;
  className?: string;
};

export function ChapterSeriesLink({ chapter, className, children }: ChapterLinkProps & { children?: ReactNode }) {
  const { _id, series, title } = chapter;
  if (!series) {
    return (
      <Link to="/publications/$publicationId" params={{ publicationId: _id }} aria-label={`Lire ${title}`} className={className}>
        {children}
      </Link>
    );
  }

  const label = series.title === title ? `${title}, voir la série` : `${title}, voir la série ${series.title}`;
  return (
    <Link to="/series/$seriesId" params={{ seriesId: series._id }} aria-label={label} className={className}>
      {children}
    </Link>
  );
}

export function ChapterNumberLink({ chapter, className }: ChapterLinkProps) {
  const label = `Chapitre ${chapter.series?.chapter ?? 1}`;
  return (
    <Link
      to="/publications/$publicationId"
      params={{ publicationId: chapter._id }}
      aria-label={`${label} · ${chapter.title}`}
      className={cn("rounded-sm underline underline-offset-3 hover:text-foreground", className)}
    >
      {label}
    </Link>
  );
}
