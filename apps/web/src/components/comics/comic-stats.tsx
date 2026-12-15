import { Eye, Heart, MessageCircle, type LucideIcon } from "lucide-react";
import { comicNumber, formatComicLikes, formatComicViews } from "@/lib/comic/format";
import { cn } from "@/lib/utils";

type Stats = { viewCount: number; likeCount: number; commentCount: number };

function Counter({ icon: Icon, count, label, showLabel }: {
  icon: LucideIcon;
  count: number | undefined;
  label: string;
  showLabel?: boolean;
}) {
  const expanded = showLabel && count !== undefined;
  return (
    <span title={label} className="inline-flex items-center gap-1.5">
      <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
      <span aria-hidden="true" className={expanded ? "sm:hidden" : undefined}>{count === undefined ? "–" : comicNumber.format(count)}</span>
      <span className={cn("sr-only", expanded && "sm:not-sr-only")}>{label}</span>
    </span>
  );
}

export function ComicViews({ count, showLabel }: { count: number | undefined; showLabel?: boolean }) {
  return <Counter icon={Eye} count={count} label={formatComicViews(count)} showLabel={showLabel} />;
}

export function PublicationStats({ publication, className }: { publication: Stats; className?: string }) {
  const { viewCount, likeCount, commentCount } = publication;
  return (
    <div className={cn("flex flex-wrap gap-y-1 text-xs font-medium tabular-nums", className)}>
      <ComicViews count={viewCount} />
      <Counter icon={Heart} count={likeCount} label={formatComicLikes(likeCount)} />
      <Counter icon={MessageCircle} count={commentCount} label={`${comicNumber.format(commentCount)} commentaire${commentCount > 1 ? "s" : ""}`} />
    </div>
  );
}
