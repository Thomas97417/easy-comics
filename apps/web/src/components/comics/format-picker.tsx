import { CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function FormatPicker({ webtoon, onChange }: { webtoon: boolean; onChange: (value: boolean) => void }) {
  return (
    <fieldset className="grid grid-cols-2 gap-3">
      <legend className="mb-2 text-sm font-bold">Format de lecture</legend>
      {[false, true].map((vertical) => (
        <label key={String(vertical)} className={cn(
          "relative flex cursor-pointer flex-col gap-1 rounded-xl border p-3 has-focus-visible:ring-2 has-focus-visible:ring-ring",
          webtoon === vertical ? "border-primary bg-accent/65" : "hover:bg-muted",
        )}>
          <input type="radio" name="format" className="sr-only" checked={webtoon === vertical} onChange={() => onChange(vertical)} />
          {webtoon === vertical && <CheckCircle2 className="absolute top-3 right-3 size-4 text-primary" />}
          <span aria-hidden className={cn("mb-2 grid h-14 gap-1 overflow-hidden rounded-sm border-2 border-foreground bg-background p-1",
            vertical ? "w-8 grid-rows-[16px_10px_16px] rounded-md" : "w-11 grid-cols-2")}>
            <span className={cn("bg-brand", !vertical && "col-span-2")} />
            <span className="bg-foreground/30" /><span className="bg-foreground/65" />
          </span>
          <strong className="text-sm">{vertical ? "Webtoon" : "Planches"}</strong>
          <span className="text-xs text-muted-foreground">{vertical ? "Défilement vertical" : "Page par page"}</span>
        </label>
      ))}
    </fieldset>
  );
}
