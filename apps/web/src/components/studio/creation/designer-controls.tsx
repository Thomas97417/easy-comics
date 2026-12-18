import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";

export function Designer({
  title,
  hint,
  action,
  disabled,
  children,
  apply,
}: {
  title: string;
  hint: string;
  action: string;
  disabled?: boolean;
  children: ReactNode;
  apply: () => void;
}) {
  return (
    <>
      <DialogHeader className="border-b px-5 py-4 pr-11">
        <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
        <DialogDescription>{hint}</DialogDescription>
      </DialogHeader>
      <div className="studio-scroll-area min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
        {children}
      </div>
      <DialogFooter className="flex-row justify-end border-t bg-muted/25 px-5 py-3">
        <DialogClose render={<Button variant="ghost" className="rounded-lg" />}>Annuler</DialogClose>
        <Button type="button" className="rounded-lg" variant="brand" disabled={disabled} onClick={apply}>
          <Check /> {action}
        </Button>
      </DialogFooter>
    </>
  );
}

export function Control({
  label,
  value,
  set,
  min = 0,
  max = 100,
  unit = "%",
}: {
  label: string;
  value: number;
  set: (value: number) => void;
  min?: number;
  max?: number;
  unit?: string;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex justify-between gap-1 font-medium">
        <span>{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {Math.round(value)}
          {unit}
        </span>
      </div>
      <Slider label={label} min={min} max={max} value={value} onValueChange={(n) => set(Number(n))} />
    </div>
  );
}

export const tileClass =
  "flex min-w-0 cursor-pointer flex-col items-center gap-1 overflow-hidden rounded-lg border p-1.5 text-[11px] font-medium transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-brand aria-pressed:bg-brand/5 aria-pressed:ring-1 aria-pressed:ring-brand";
