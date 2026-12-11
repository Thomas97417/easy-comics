import { useState } from "react";
import type { ComponentProps } from "react";
import { Input } from "./input";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

type PasswordInputProps = Omit<ComponentProps<"input">, "type"> & {
  inputClassName?: string;
  visibilityLabels?: { show: string; hide: string };
};

const defaultVisibilityLabels = { show: "Show password", hide: "Hide password" };

export default function PasswordInput({
  className,
  inputClassName,
  required = true,
  visibilityLabels = defaultVisibilityLabels,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={cn("relative w-full", className)}>
      <Input
        {...props}
        type={visible ? "text" : "password"}
        required={required}
        className={cn("bg-transparent pr-9", inputClassName)}
      />
      <button
        type="button"
        aria-label={visible ? visibilityLabels.hide : visibilityLabels.show}
        aria-controls={props.id}
        className="absolute top-1/2 right-0.5 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        onClick={() => setVisible((v) => !v)}
      >
        {visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
      </button>
    </div>
  );
}
