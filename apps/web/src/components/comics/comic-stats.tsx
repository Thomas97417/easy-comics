import { BookOpen, Eye, Heart, MessageCircle, type LucideIcon } from "lucide-react";
import { comicChapters, formatComicComments, formatComicLikes, formatComicViews } from "@/lib/comic/format";
import { compactNumber } from "@/lib/format-count";
import { cn } from "@/lib/utils";

type Stats = { viewCount: number; likeCount: number; commentCount?: number };

function Counter({ icon: Icon, count, label }: {
  icon: LucideIcon;
  count: number | undefined;
  label: string;
}) {
  return (
    <span title={label} className="inline-flex items-center gap-1.5">
      <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
      <span aria-hidden="true">{count === undefined ? "–" : compactNumber.format(count)}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function ComicViews({ count }: { count: number | undefined }) {
  return <Counter icon={Eye} count={count} label={formatComicViews(count)} />;
}

export function ComicLikes({ count }: { count: number }) {
  return <Counter icon={Heart} count={count} label={formatComicLikes(count)} />;
}

export function ComicChapters({ count }: { count: number }) {
  return <Counter icon={BookOpen} count={count} label={comicChapters(count)} />;
}

export function ComicComments({ count }: { count: number }) {
  return <Counter icon={MessageCircle} count={count} label={formatComicComments(count)} />;
}

export function PublicationStats({ publication, className }: { publication: Stats; className?: string }) {
  const { viewCount, likeCount, commentCount } = publication;
  return (
    <div className={cn("flex flex-wrap gap-y-1 text-xs font-medium tabular-nums", className)}>
      <ComicViews count={viewCount} />
      <ComicLikes count={likeCount} />
      {commentCount !== undefined && <ComicComments count={commentCount} />}
    </div>
  );
}
