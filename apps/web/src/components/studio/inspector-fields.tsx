import { useState } from "react";
import type { ChangeEvent, CSSProperties, KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { clamp } from "@/lib/comic/geometry";
import { StudioMenu } from "./studio-controls";
import { useDraftValue, type TextFieldDraft } from "./use-studio-text-draft";

type NumberProps = {
  label: string;
  value: number;
  prefix?: string;
  suffix?: string;
  min?: number;
  max?: number;
  disabled?: boolean;
  className?: string;
  onCommit: (value: number) => void;
};

const fieldClass =
  "h-8 rounded-[7px] border-transparent bg-muted px-2.5 text-xs font-medium tabular-nums hover:border-input focus-visible:bg-background";

export function NumberField({
  label,
  value,
  prefix,
  suffix,
  min,
  max,
  disabled,
  className,
  onCommit,
}: NumberProps) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    if (draft?.trim()) {
      const number = Number(draft);
      if (Number.isFinite(number))
        onCommit(clamp(Math.round(number), min ?? -Infinity, max ?? Infinity));
    }
    setDraft(null);
  }

  return (
    <label className="relative block min-w-0">
      {prefix && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-[11px] font-medium text-muted-foreground"
        >
          {prefix}
        </span>
      )}
      <Input
        aria-label={label}
        type="number"
        min={min}
        max={max}
        disabled={disabled}
        value={draft ?? Number(value.toFixed(2))}
        className={cn("studio-number", fieldClass, prefix && "pl-7", suffix && "pr-7", className)}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setDraft(null);
        }}
      />
      {suffix && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[10px] text-muted-foreground"
        >
          {suffix}
        </span>
      )}
    </label>
  );
}

export function FontSizeField(props: Pick<NumberProps, "label" | "value" | "onCommit" | "disabled" | "className">) {
  return <NumberField {...props} suffix="px" min={6} max={640} />;
}

export function ColorField({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  onCommit: (color: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label
      className={cn(
        "relative flex h-8 min-w-0 items-center gap-2 rounded-[7px] bg-muted px-2 text-[10px] font-medium text-muted-foreground focus-within:ring-1 focus-within:ring-ring",
        disabled && "opacity-50",
      )}
    >
      <span
        className="size-4 shrink-0 rounded-[4px] border border-foreground/10"
        style={{ backgroundColor: draft ?? value }}
      />
      <span className="truncate">{(draft ?? value).toUpperCase()}</span>
      <input
        type="color"
        aria-label={label}
        disabled={disabled}
        value={draft ?? value}
        className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
        onInput={(event) => setDraft(event.currentTarget.value)}
        onChange={(event) => {
          onCommit(event.currentTarget.value);
          setDraft(null);
        }}
        onBlur={() => setDraft(null)}
      />
    </label>
  );
}

export function ChoiceField<T extends string>({
  label,
  value,
  options,
  disabled,
  onSelect,
  onPreview,
}: {
  label: string;
  value?: T;
  options: readonly { value: T; name: string; style?: CSSProperties }[];
  disabled?: boolean;
  onSelect: (value: T) => void;
  onPreview?: (value: T | null) => void;
}) {
  const selected = options.find((item) => item.value === value);
  return (
    <DropdownMenu
      onOpenChange={(open) => { if (!open) onPreview?.(null); }}
      onItemHighlighted={(element, { reason }) => {
        // Opening the menu can focus the first item without any user navigation.
        if (!onPreview || !element || reason === "none") return;
        const option = options.find((item) => item.value === element.dataset.value);
        if (option) onPreview(option.value);
      }}
    >
      <DropdownMenuTrigger
        aria-label={label}
        disabled={disabled}
        render={
          <Button
            type="button"
            variant="ghost"
            className={cn(fieldClass, "w-full cursor-pointer justify-between hover:bg-muted")}
          />
        }
      >
        <span className="truncate" style={selected?.style}>
          {selected?.name ?? "Personnalisé"}
        </span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <StudioMenu align="end">
        {options.map((item) => (
          <DropdownMenuItem
            key={item.value}
            data-value={item.value}
            onPointerEnter={(event) => {
              if (event.pointerType !== "touch") onPreview?.(item.value);
            }}
            onPointerLeave={() => onPreview?.(null)}
            onClick={() => onSelect(item.value)}
          >
            <span className="flex-1" style={item.style}>{item.name}</span>{" "}
            {item.value === value && <Check className="size-3.5 text-primary" />}
          </DropdownMenuItem>
        ))}
      </StudioMenu>
    </DropdownMenu>
  );
}

export type { TextFieldDraft } from "./use-studio-text-draft";

export function TextField({
  id,
  label,
  value,
  editable = true,
  multiline,
  className,
  draft: controlledDraft,
  onPreview,
  onCommit,
}: {
  id?: string;
  label: string;
  value: string;
  editable?: boolean;
  multiline?: boolean;
  className?: string;
  draft?: TextFieldDraft;
  onPreview?: (value: string | null) => void;
  onCommit: (value: string) => void;
}) {
  const [localDraft, setLocalDraft] = useState<string | null>(null);
  const sharedDraft = useDraftValue(controlledDraft);
  const draft = controlledDraft ? sharedDraft : localDraft;
  function setDraft(value: string | null) {
    if (controlledDraft) controlledDraft.onChange(value);
    else setLocalDraft(value);
    onPreview?.(value);
  }
  const attributes = {
    id,
    "aria-label": label,
    disabled: !editable,
    value: draft ?? value,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft(event.currentTarget.value),
    onBlur: () => {
      if (draft !== null) onCommit(draft);
      setDraft(null);
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (event.key === "Enter" && !multiline) event.currentTarget.blur();
      if (event.key === "Escape") setDraft(null);
    },
  };
  return multiline ? (
    <textarea
      {...attributes}
      rows={3}
      className={cn(
        "w-full resize-y rounded-[7px] border border-transparent bg-muted px-2.5 py-2 text-xs leading-relaxed outline-none focus-visible:border-ring focus-visible:bg-background focus-visible:ring-1 focus-visible:ring-ring/50 disabled:opacity-50",
        className,
      )}
    />
  ) : (
    <Input {...attributes} className={cn(fieldClass, className)} />
  );
}
