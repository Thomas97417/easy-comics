import type { ComponentProps, ReactNode } from "react";
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Props = Pick<ComponentProps<typeof DialogContent>, "initialFocus" | "finalFocus" | "portalContainer"> & {
  title: string;
  titleAction?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  busy?: boolean;
};

export function ComicDialogContent({ title, titleAction, description, children, className, busy, ...dialogProps }: Props) {
  return (
    <DialogContent
      {...dialogProps}
      showCloseButton={!busy}
      className={cn(
        "max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] gap-0 overflow-y-auto overscroll-contain rounded-lg border p-0 shadow-xl ring-0 sm:max-w-md",
        "[&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:size-9",
        className,
      )}
    >
      <DialogHeader className={cn("gap-1.5 border-b py-5 pr-16 pl-5 sm:pl-6", titleAction && "flex-row flex-wrap items-center justify-between")}>
        <DialogTitle className="comic-type text-2xl sm:text-3xl">{title}</DialogTitle>
        {titleAction}
        {description && <DialogDescription className="line-clamp-2 w-full text-sm wrap-anywhere">{description}</DialogDescription>}
      </DialogHeader>
      {children}
    </DialogContent>
  );
}
