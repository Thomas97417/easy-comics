import type { ReactNode } from "react";
import { FileText } from "lucide-react";

type Props = {
  pageName: string;
  id: string;
  children: ReactNode;
};

export function ComposerContext({ pageName, id, children }: Props) {
  return (
    <div className="mb-2 grid shrink-0 grid-cols-1 gap-2 text-xs leading-4">
      <p id={id} className="flex min-w-0 items-center gap-1.5">
        <FileText aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate font-semibold" title={pageName}>{pageName}</span>
      </p>
      <div className="divide-y overflow-hidden rounded-lg border bg-muted/40 empty:hidden">
        {children}
      </div>
    </div>
  );
}
