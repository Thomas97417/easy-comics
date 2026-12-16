import type { ComponentProps, ReactNode } from "react";
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  busy?: boolean;
  initialFocus?: ComponentProps<typeof DialogContent>["initialFocus"];
  portalContainer?: ComponentProps<typeof DialogContent>["portalContainer"];
};

export function ComicDialogContent({ title, description, children, className, busy, initialFocus, portalContainer }: Props) {
  return (
    <DialogContent
      showCloseButton={!busy}
      initialFocus={initialFocus}
      portalContainer={portalContainer}
      className={cn(
        "max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] gap-0 overflow-y-auto overscroll-contain rounded-lg border p-0 shadow-xl ring-0 sm:max-w-md",
        "[&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:size-9",
        className,
      )}
    >
      <DialogHeader className="gap-1.5 border-b py-5 pr-16 pl-5 sm:pl-6">
        <DialogTitle className="comic-type text-2xl sm:text-3xl">{title}</DialogTitle>
        {description && <DialogDescription className="line-clamp-2 text-sm wrap-anywhere">{description}</DialogDescription>}
      </DialogHeader>
      {children}
    </DialogContent>
  );
}
