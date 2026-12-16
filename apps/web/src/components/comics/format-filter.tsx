import type { FormatFilter } from "@/lib/comic/series-sort";

export function ReadingFormatFilter({ format, onChange }: {
  format?: FormatFilter;
  onChange: (format?: FormatFilter) => void;
}) {
  return (
    <div role="group" aria-label="Format de lecture" className="inline-flex gap-1 rounded-lg border bg-muted/50 p-1">
      {([undefined, "planches", "webtoon"] as const).map((value) => (
        <button key={value ?? "all"} type="button" aria-pressed={format === value}
          className="cursor-pointer rounded-md px-3 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-primary aria-pressed:shadow-sm sm:text-sm"
          onClick={() => onChange(value)}>
          {value === "webtoon" ? "Webtoons" : value === "planches" ? "Planches" : "Tous les formats"}
        </button>
      ))}
    </div>
  );
}
