import { useEffect, useEffectEvent, useState } from "react";
import type { ChangeEvent, KeyboardEvent, ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { StudioMenu } from "./studio-controls";
import { useNumberField, type NumberFieldOptions } from "./use-number-field";
import { useDraftValue } from "@/hooks/use-draft-value";
import type { TextFieldDraft } from "./use-studio-text-draft";

type NumberProps = {
  label: string;
  prefix?: string;
  suffix?: string;
  className?: string;
} & NumberFieldOptions;

const fieldClass =
  "h-8 rounded-[7px] border-transparent bg-muted px-2.5 text-xs font-medium tabular-nums hover:border-input focus-visible:bg-background";

export function NumberField({ label, prefix, suffix, className, ...props }: NumberProps) {
  const field = useNumberField(props);
  const { min, max, disabled } = props;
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
        {...field}
        aria-label={label}
        title={disabled ? undefined : "Glissez horizontalement pour ajuster, avec Maj pour un pas de 10. Cliquez pour saisir une valeur."}
        type="number"
        min={min}
        max={max}
        disabled={disabled}
        className={cn(
          "studio-number cursor-ew-resize focus:cursor-text data-dragging:cursor-ew-resize data-dragging:caret-transparent data-dragging:ring-1 data-dragging:ring-primary",
          fieldClass, prefix && "pl-7", suffix && "pr-7", className,
        )}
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

export function FontSizeField(props: Pick<NumberProps, "label" | "value" | "onCommit" | "onPreview" | "disabled" | "className">) {
  return <NumberField {...props} suffix="px" min={6} max={640} />;
}

export { ColorField } from "./colors/color-field";

export function ChoiceTrigger({ label, disabled, children, popover }: {
  label: string; disabled?: boolean; children: ReactNode; popover?: boolean;
}) {
  const Trigger = popover ? PopoverTrigger : DropdownMenuTrigger;
  return (
    <Trigger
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
      <span className="truncate">{children}</span>
      <ChevronDown className="size-3.5 text-muted-foreground" />
    </Trigger>
  );
}

export function ChoiceField<T extends string>({
  label,
  value,
  options,
  disabled,
  onSelect,
}: {
  label: string;
  value?: T;
  options: readonly { value: T; name: string }[];
  disabled?: boolean;
  onSelect: (value: T) => void;
}) {
  const selected = options.find((item) => item.value === value);
  return (
    <DropdownMenu>
      <ChoiceTrigger label={label} disabled={disabled}>{selected?.name ?? "Personnalisé"}</ChoiceTrigger>
      <StudioMenu align="end">
        {options.map((item) => (
          <DropdownMenuItem key={item.value} data-value={item.value} onClick={() => onSelect(item.value)}>
            <span className="flex-1">{item.name}</span>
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
  placeholder,
  autoFocus,
  commitOnPause,
  maxLength,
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
  placeholder?: string;
  autoFocus?: boolean;
  commitOnPause?: boolean;
  maxLength?: number;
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
  function commit() {
    if (draft !== null && editable) onCommit(draft);
    setDraft(null);
  }
  const save = useEffectEvent(commit);
  useEffect(() => {
    if (!commitOnPause || draft === null) return;
    const timer = window.setTimeout(() => save(), 1500);
    return () => window.clearTimeout(timer);
  }, [commitOnPause, draft]);
  const attributes = {
    id,
    autoFocus,
    placeholder,
    maxLength,
    "aria-label": label,
    disabled: !editable,
    value: draft ?? value,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft(event.currentTarget.value),
    onBlur: commit,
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
