import type { readingSummary } from "@/lib/comic/reading-summary";
import { cn } from "@/lib/utils";

export function ReadingProgressBar({ title, summary, className }: {
  title: string;
  summary: ReturnType<typeof readingSummary>;
  className?: string;
}) {
  return (
    <progress
      aria-label={title} aria-valuetext={summary.position} value={summary.value} max={summary.max}
      className={cn(
        "block h-1 min-w-0 appearance-none overflow-hidden rounded-full bg-border accent-brand",
        "[&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-brand",
        className,
      )}
    />
  );
}
