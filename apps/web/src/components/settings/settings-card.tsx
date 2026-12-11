import type { ComponentProps, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const settingsAction = "min-h-10 cursor-pointer gap-2 rounded-lg px-3 text-sm font-bold focus-visible:ring-2";

export function SettingsPanel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("settings-panel rounded-2xl bg-card text-card-foreground", className)}
      {...props}
    />
  );
}

export function SettingsRow({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="grid items-start gap-3 px-4 py-4 sm:px-6 sm:py-5 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] md:gap-6">
      <div className="space-y-1">
        <h2 className="text-[0.975rem] font-extrabold tracking-tight sm:text-base">{title}</h2>
        <p className="max-w-[35ch] text-sm leading-5 text-muted-foreground">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function SettingsSave({
  busy,
  disabled,
  children,
}: { busy: boolean; disabled: boolean; children: string }) {
  return (
    <Button type="submit" disabled={disabled || busy} className={cn(settingsAction, "settings-save")}>
      {busy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
      {busy ? "Enregistrement…" : children}
    </Button>
  );
}
