import type { ComponentProps, ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PasswordInput from "@/components/ui/password-input";
import { cn } from "@/lib/utils";

const inputClassName = "h-12 rounded-md bg-background px-3 text-base dark:bg-background md:text-sm";
const passwordVisibilityLabels = { show: "Afficher le mot de passe", hide: "Masquer le mot de passe" };

type AuthFieldProps = Omit<ComponentProps<"input">, "children" | "className"> & {
  id: string;
  label: string;
  errors: readonly ({ message?: string } | undefined)[];
  hint?: string;
  labelAction?: ReactNode;
  hideLabel?: boolean;
};

export function AuthField({ id, label, errors, hint, labelAction, hideLabel, type = "text", ...props }: AuthFieldProps) {
  const messages = errors.flatMap((error) => error?.message ? [error.message] : []);
  const hasErrors = messages.length > 0;
  const inputProps = {
    ...props,
    id,
    "aria-invalid": hasErrors || undefined,
    "aria-describedby": hasErrors ? `${id}-errors` : hint ? `${id}-hint` : undefined,
  };

  return (
    <div className="space-y-1.5">
      <div className={cn("flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1", hideLabel && "sr-only")}>
        <Label htmlFor={id} className="text-sm font-semibold leading-5">{label}</Label>
        {labelAction}
      </div>
      {type === "password" ? (
        <PasswordInput
          {...inputProps}
          visibilityLabels={passwordVisibilityLabels}
          inputClassName={cn(inputClassName, "pr-10")}
        />
      ) : (
        <Input {...inputProps} type={type} className={inputClassName} />
      )}
      {hasErrors ? (
        <ul id={`${id}-errors`} role="alert" className="space-y-0.5 text-xs leading-5 text-destructive">
          {messages.map((message) => <li key={message}>{message}</li>)}
        </ul>
      ) : hint && (
        <p id={`${id}-hint`} className="text-xs leading-5 text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}
