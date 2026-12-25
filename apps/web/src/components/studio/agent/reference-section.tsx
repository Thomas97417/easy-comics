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
  children: ReactNode;
};

// Une source activée peut n’avoir aucun contenu à joindre à cette demande.
export function ReferenceSection({
  icon: Icon, title, detail, action, enabled, included = enabled, disabled, onChange, children,
}: Props) {
  return (
    <section className={cn("overflow-hidden rounded-xl border bg-card", included && "border-primary/35")}>
      <label className={cn("flex cursor-pointer items-center gap-2.5 p-3", included && "bg-accent/65")}>
        <Icon aria-hidden="true" className={cn("size-5 shrink-0", included ? "text-primary" : "text-muted-foreground")} />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold">{title}</span>
          <span className="block text-muted-foreground">{detail}</span>
        </span>
        <Switch aria-label={action} checked={enabled} disabled={disabled} onCheckedChange={onChange} />
      </label>
      {children}
    </section>
  );
}
