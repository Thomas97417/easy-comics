import { useState } from "react";
import { getProviderKeyPreview, type ProviderKeyPreview } from "@my-better-t-app/backend/agent/key-preview";
import type { DirectProvider } from "@my-better-t-app/backend/agent/models";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { providerKeyPreviewParts, ProviderKeyPreviewText } from "./provider-key-preview";

export function ProviderKeyInput({ provider, id, value, savedPreview, onChange, disabled, autoFocus, placeholder, className }: {
  provider: DirectProvider;
  id: string;
  value: string;
  savedPreview?: ProviderKeyPreview | null;
  onChange: (value: string) => void;
  disabled: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  // Lay out the placeholder so the suffix stays visible when the mask is wider than the input.
  const placeholderPreview = value ? null : savedPreview;
  const enteredPreview = !editing || disabled ? getProviderKeyPreview(value, provider) : null;
  const preview = enteredPreview ?? placeholderPreview;
  const previewId = `${id}-preview`;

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
        autoFocus={autoFocus}
        required
        placeholder={savedPreview ? providerKeyPreviewParts(savedPreview).join("") : placeholder}
        aria-describedby={placeholderPreview ? previewId : undefined}
        className={cn(
          "h-9 text-sm",
          className,
          savedPreview && "placeholder:text-transparent",
          enteredPreview && "text-transparent caret-transparent",
        )}
      />
      {preview && (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-2.5 inset-y-0 flex items-center overflow-hidden text-sm md:text-xs",
            placeholderPreview && "text-muted-foreground italic",
            disabled && "opacity-50",
          )}
        >
          <ProviderKeyPreviewText preview={preview} />
        </div>
      )}
      <span id={previewId} role="status" className="sr-only">
        {placeholderPreview && "Clé enregistrée. "}
        {preview && (preview.prefix
          ? `Préfixe « ${preview.prefix} », derniers caractères « ${preview.suffix} ».`
          : `Derniers caractères « ${preview.suffix} ».`)}
      </span>
    </div>
  );
}
