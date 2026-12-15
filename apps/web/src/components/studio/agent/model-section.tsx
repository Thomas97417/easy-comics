import { useId, useRef } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import {
  DropdownMenuGroup, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type Choice<T extends string> = {
  value: T;
  label: string;
  detail: string;
  summary?: string;
  unavailable?: string;
};

type Props<T extends string> = {
  label: string;
  icon: LucideIcon;
  value: T;
  choices: Choice<T>[];
  open: boolean;
  toggle: () => void;
  disabled: boolean;
  select: (value: T) => void;
};

export function ModelSection<T extends string>({ label, icon: Icon, value, choices, open, toggle, disabled, select }: Props<T>) {
  const id = useId();
  const selected = useRef<HTMLDivElement>(null);
  const current = choices.find((choice) => choice.value === value)!;
  const ordered = [...choices].sort((a, b) => Number(!!a.unavailable) - Number(!!b.unavailable));
  return (
    <DropdownMenuGroup aria-label={label}>
      <DropdownMenuItem
        closeOnClick={false}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(event) => {
          toggle();
          // Collapsing a previous section changes the menu indices. Focus after the new list is mounted.
          if (!open && event.detail === 0) requestAnimationFrame(() => selected.current?.focus());
        }}
        className="group min-h-14 cursor-pointer gap-2.5 rounded-lg px-2.5 focus-visible:ring-1 focus-visible:ring-ring aria-expanded:bg-muted"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background text-foreground group-aria-expanded:border-primary/20 group-aria-expanded:bg-accent group-aria-expanded:text-primary">
          <Icon aria-hidden="true" />
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="text-[13px] leading-4 font-semibold">{label}</span>
          <span className={cn("text-[11px] leading-4 text-muted-foreground", current.unavailable && "text-primary")}>
            {current.summary ?? current.label + " · " + current.detail}
            {current.unavailable && " · " + current.unavailable}
          </span>
        </span>
        <ChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground motion-safe:transition-transform group-aria-expanded:rotate-180" />
      </DropdownMenuItem>
      {open && (
        <DropdownMenuRadioGroup
          id={id}
          aria-label={label}
          value={value}
          onValueChange={select}
          disabled={disabled}
          className="my-1 ml-6 space-y-0.5 border-l border-input pl-2"
        >
          {ordered.map((choice) => (
            <DropdownMenuRadioItem
              key={choice.value}
              ref={choice === current ? selected : undefined}
              value={choice.value}
              disabled={!!choice.unavailable}
              closeOnClick={false}
              className="min-h-11 cursor-pointer gap-1.5 py-1.5 pr-7 focus:bg-muted focus:text-foreground focus:**:text-inherit focus-visible:ring-1 focus-visible:ring-ring data-checked:bg-accent data-checked:text-accent-foreground data-[disabled]:opacity-75"
            >
              <span className="grid min-w-0 flex-1 leading-4">
                <span className="font-medium">{choice.label}</span>
                <span className="text-[11px] text-muted-foreground">{choice.detail}</span>
              </span>
              {choice.unavailable && (
                <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium">{choice.unavailable}</span>
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      )}
    </DropdownMenuGroup>
  );
}
