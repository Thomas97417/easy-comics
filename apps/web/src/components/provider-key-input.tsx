import { useState } from "react";
import { getProviderKeyPreview } from "@my-better-t-app/backend/agent/key-preview";
import type { DirectProvider } from "@my-better-t-app/backend/agent/models";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function ProviderKeyInput({ provider, id, value, onChange, disabled, placeholder, className }: {
  provider: DirectProvider;
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  placeholder?: string;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const preview = !editing || disabled ? getProviderKeyPreview(value, provider) : null;

  return (
    <div className="relative">
      <Input
        id={id}
        type="password"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        onPaste={() => setEditing(false)}
        onBlur={() => setEditing(false)}
        onKeyDown={() => setEditing(true)}
        onPointerDown={() => setEditing(true)}
        autoComplete="off"
        spellCheck={false}
        maxLength={512}
        disabled={disabled}
        required
        placeholder={placeholder}
        className={cn("h-9 text-sm", className, preview && "text-transparent caret-transparent")}
      />
      {preview && (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-2.5 inset-y-0 flex items-center overflow-hidden font-mono text-sm md:text-xs",
            disabled && "opacity-50",
          )}
        >
          <span className="shrink-0">{preview.prefix}</span>
          <span className="min-w-0 overflow-hidden whitespace-nowrap">
            {"•".repeat(value.trim().length - preview.prefix.length - preview.suffix.length)}
          </span>
          <span className="shrink-0">{preview.suffix}</span>
        </div>
      )}
      <span role="status" className="sr-only">
        {preview && (preview.prefix
          ? `Préfixe « ${preview.prefix} », derniers caractères « ${preview.suffix} ».`
          : `Derniers caractères « ${preview.suffix} ».`)}
      </span>
    </div>
  );
}
