import { maxComicTitleLength } from "@my-better-t-app/backend/comic-file";
import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { creationInput } from "./creation-ui";

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
};

export function TitleField({ label, value, onChange, disabled }: Props) {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-sm font-bold">{label}</Label>
      <Input
        id={id} className={cn(creationInput, "h-11")} required maxLength={maxComicTitleLength}
        value={value} onChange={event => onChange(event.target.value)} disabled={disabled}
      />
    </div>
  );
}
