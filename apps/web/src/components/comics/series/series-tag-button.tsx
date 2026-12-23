import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { Minus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { comicSeriesCount } from "@/lib/comic/format";
import { compactNumber } from "@/lib/format-count";
import { cn } from "@/lib/utils";

const tagStyle = "h-auto min-h-8 max-w-full rounded-lg px-2.5 py-1 text-[13px] font-medium whitespace-normal hover:border-primary/40 pointer-coarse:min-h-10";
const styles = {
  neutral: { className: cn(buttonVariants({ variant: "outline" }), tagStyle), hint: "Cliquer pour inclure." },
  included: { className: cn(buttonVariants({ variant: "secondary" }), tagStyle), hint: "Inclus. Cliquer pour exclure." },
  excluded: {
    className: cn(buttonVariants(), tagStyle, "relative bg-destructive pr-1 pl-4 text-white hover:bg-destructive/90 dark:text-background"),
    hint: "Exclu. Cliquer pour retirer le filtre.",
  },
  selected: { className: cn(buttonVariants(), tagStyle), hint: undefined },
};

export function SeriesTagButton({ tag, state, count, onToggle }: {
  tag: SeriesTag;
  state: keyof typeof styles;
  count?: number | null;
  onToggle: (tag: SeriesTag, button: HTMLButtonElement) => void;
}) {
  const { className, hint } = styles[state];
  const disabled = count === 0 && state === "neutral";
  const series = count == null ? undefined : comicSeriesCount(count);
  return (
    <button
      type="button" className={className} aria-pressed={state !== "neutral"} disabled={disabled} title={series}
      aria-description={count === undefined ? undefined : [series, !disabled && hint].filter(Boolean).join(". ")}
      onClick={event => onToggle(tag, event.currentTarget)}
    >
      {state === "excluded" && <Minus className="absolute left-1 size-2.5 stroke-3" aria-hidden="true" />}
      {tag}
      {count !== undefined && (
        <span aria-hidden="true" className="min-w-5 rounded-md bg-current/10 px-1 text-[11px] leading-5 font-semibold tabular-nums">
          {count === null ? "…" : compactNumber.format(count)}
        </span>
      )}
    </button>
  );
}
