import { useId, type ComponentProps, type ReactNode } from "react";
import { LoaderCircle, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const settingsAction = "min-h-10 cursor-pointer gap-2 rounded-md px-4 text-sm font-semibold focus-visible:ring-2";

export function SettingsPanel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("settings-panel rounded-lg bg-card text-card-foreground", className)}
      {...props}
    />
  );
}

export function SettingsCard({ title, description, icon: Icon, children }: {
  title: string;
  description?: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="settings-panel settings-framed-card flex min-w-0 flex-col rounded-sm bg-card text-card-foreground"
    >
      <header className="print-panel space-y-1.5 border-b bg-muted/45 px-4 py-4 sm:px-5">
        <h3 id={titleId} className="flex items-center gap-2">
          <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" />
          <span className="comic-type print-title text-lg">{title}</span>
        </h3>
        {description && <p className="text-sm leading-5 text-pretty text-muted-foreground">{description}</p>}
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 sm:p-5">{children}</div>
    </section>
  );
}

export function SettingsRow({ title, description, children }: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="grid items-start gap-3 px-4 py-4 sm:px-6 sm:py-5 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] md:gap-6">
      <div className="space-y-1.5">
        <h2 className="comic-type print-title text-lg">{title}</h2>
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
    <Button type="submit" disabled={disabled || busy} variant="secondary" className={settingsAction}>
      {busy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
      {busy ? "Enregistrement…" : children}
    </Button>
  );
}
