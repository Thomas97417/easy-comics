import { useId, useRef } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { DropdownMenuGroup, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ModelChoices, type Choice } from "./model-choices";
import { ModelUsageIndicator } from "./model-usage";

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
  const warning = current.locked ? "Studio requis" : current.unavailable;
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
          <span className={cn("text-[11px] leading-4 text-muted-foreground", warning && "text-primary")}>
            {current.summary ?? current.label + " · " + current.detail}
            {warning && " · " + warning}
          </span>
        </span>
        {current.usage && <ModelUsageIndicator usage={current.usage} compact />}
        <ChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground motion-safe:transition-transform group-aria-expanded:rotate-180" />
      </DropdownMenuItem>
      {open && (
        <ModelChoices id={id} label={label} choices={choices} selected={selected}
          value={value} onSelect={select} disabled={disabled} />
      )}
    </DropdownMenuGroup>
  );
}
