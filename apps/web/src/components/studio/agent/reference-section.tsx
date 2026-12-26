import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

type Props = {
  icon: LucideIcon;
  title: string;
  detail: string;
  action: string;
  enabled: boolean;
  included?: boolean;
  disabled?: boolean;
  onChange: (enabled: boolean) => void;
  children?: ReactNode;
};

// Une option activée peut n’avoir aucun contenu à joindre à cette demande.
export function ReferenceSection({
  icon: Icon, title, detail, action, enabled, included = enabled, disabled, onChange, children,
}: Props) {
  return (
    <div className="p-3 sm:px-4">
      <label className="flex cursor-pointer items-center gap-3">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg",
          included ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="block text-sm font-semibold">{title}</span>
          <span className="block leading-4 text-muted-foreground">{detail}</span>
        </span>
        <Switch aria-label={action} checked={enabled} disabled={disabled} onCheckedChange={onChange}
          className={enabled && !included ? "data-checked:bg-muted-foreground" : undefined} />
      </label>
      {children && <div className="mt-1.5 min-[370px]:ml-13">{children}</div>}
    </div>
  );
}
