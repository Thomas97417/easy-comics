import type { ReactNode } from "react";
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import "./comic-dialog.css";

type Props = {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  busy?: boolean;
};

export function ComicDialogContent({ title, description, children, className, busy }: Props) {
  return (
    <DialogContent
      showCloseButton={!busy}
      className={cn(
        "site-theme comic-dialog max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] gap-0 overflow-y-auto overscroll-contain rounded-lg border-[3px] border-(--site-ink) p-0 shadow-[5px_5px_var(--site-shadow)] ring-0 sm:max-w-md",
        className,
      )}
    >
      <DialogHeader className="relative isolate gap-1 border-b-[3px] border-(--site-ink) bg-(--site-yellow) px-5 py-4 pr-16 text-(--site-ink) sm:px-6 sm:pr-16">
        <DialogTitle className="comic-type text-[1.875rem] sm:text-4xl">{title}</DialogTitle>
        {description && <DialogDescription className="line-clamp-2 text-sm font-bold wrap-anywhere text-current">{description}</DialogDescription>}
      </DialogHeader>
      {children}
    </DialogContent>
  );
}
