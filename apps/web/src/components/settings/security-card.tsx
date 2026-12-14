import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

type Props = {
  title: string;
  description: string;
  icon: LucideIcon;
  children: ReactNode;
};

export function SecurityCard({ title, description, icon: Icon, children }: Props) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="settings-panel settings-security-card min-w-0 rounded-sm bg-card text-card-foreground"
    >
      <header className="print-panel space-y-1.5 border-b bg-muted/45 px-4 py-4 sm:px-5">
        <h3 id={titleId} className="flex items-center gap-2">
          <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" />
          <span className="comic-type print-title text-lg">{title}</span>
        </h3>
        <p className="text-sm leading-5 text-pretty text-muted-foreground">{description}</p>
      </header>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </section>
  );
}
