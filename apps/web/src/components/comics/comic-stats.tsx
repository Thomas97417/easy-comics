import { Eye, Heart, MessageCircle, type LucideIcon } from "lucide-react";
import { formatComicComments, formatComicLikes, formatComicViews } from "@/lib/comic/format";
import { compactNumber } from "@/lib/format-count";
import { cn } from "@/lib/utils";

type Stats = { viewCount: number; likeCount: number; commentCount?: number };

function Counter({ icon: Icon, count, label, suffix }: {
  icon: LucideIcon;
  count: number | undefined;
  label: string;
  suffix?: string;
}) {
  return (
    <span title={label} className="inline-flex items-center gap-1.5">
      <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
      <span aria-hidden="true">
        {count === undefined ? "–" : compactNumber.format(count)}
        {suffix && <span className="hidden sm:inline"> {suffix}</span>}
      </span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function ComicViews({ count, showLabel }: { count: number | undefined; showLabel?: boolean }) {
  const suffix = showLabel && count !== undefined ? (count > 1 ? "vues" : "vue") : undefined;
  return <Counter icon={Eye} count={count} label={formatComicViews(count)} suffix={suffix} />;
}

export function ComicLikes({ count, showLabel }: { count: number; showLabel?: boolean }) {
  return <Counter icon={Heart} count={count} label={formatComicLikes(count)} suffix={showLabel ? "J’aime" : undefined} />;
}

export function ComicComments({ count }: { count: number }) {
  return <Counter icon={MessageCircle} count={count} label={formatComicComments(count)} />;
}

export function PublicationStats({ publication, showLabels, className }: {
  publication: Stats;
  showLabels?: boolean;
  className?: string;
}) {
  const { viewCount, likeCount, commentCount } = publication;
  return (
    <div className={cn("flex flex-wrap gap-y-1 text-xs font-medium tabular-nums", className)}>
      <ComicViews count={viewCount} showLabel={showLabels} />
      <ComicLikes count={likeCount} showLabel={showLabels} />
      {commentCount !== undefined && <ComicComments count={commentCount} />}
    </div>
  );
}
