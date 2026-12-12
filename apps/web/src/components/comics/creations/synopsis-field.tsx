import { maxSynopsisLength } from "@my-better-t-app/backend/comic-file";
import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { creationInput } from "./creation-ui";

type Props = { value: string; onChange: (value: string) => void; disabled: boolean };

export function SynopsisField({ value, onChange, disabled }: Props) {
  const id = useId();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <Label htmlFor={id} className="gap-1.5 text-sm font-bold">
          Résumé <span className="text-xs font-medium text-muted-foreground">(facultatif)</span>
        </Label>
        <span id={`${id}-count`} className="text-xs tabular-nums text-muted-foreground">
          {value.length} / {maxSynopsisLength}
        </span>
      </div>
      <Textarea
        id={id} aria-describedby={`${id}-count`} rows={4} maxLength={maxSynopsisLength} value={value}
        disabled={disabled} onChange={(event) => onChange(event.target.value)}
        placeholder="Donnez envie de lire la suite…"
        className={cn(creationInput, "block min-h-20 placeholder:text-muted-foreground/80")}
      />
    </div>
  );
}
