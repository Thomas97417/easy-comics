import type { ReactNode } from "react";
import { DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { comicButton } from "../comic-layout";

export const creationButton = cn(comicButton, "creation-button cursor-pointer rounded-[9px] font-extrabold");
export const publishButton = cn(creationButton, "creation-yellow");
export const creationDialog = "creation-panel creation-dialog max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] gap-0 overflow-y-auto overscroll-contain rounded-2xl p-0 ring-0 sm:max-w-md";

export function CreationTitle({ children }: { children: ReactNode }) {
  return (
    <DialogHeader className="creation-band border-b-2 border-(--site-ink) px-5 py-4 pr-14 sm:px-6 sm:pr-16">
      <DialogTitle className="creation-heading text-3xl sm:text-4xl">{children}</DialogTitle>
    </DialogHeader>
  );
}

export function SectionHeading({ id, title, count, more, children }: {
  id: string;
  title: string;
  count?: number;
  more: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-10 items-center gap-2 sm:gap-3">
      <h2 id={id} className="creation-heading text-[1.625rem] min-[360px]:text-[1.75rem] sm:text-[2.125rem]">{title}</h2>
      {count !== undefined && (
        <span className="min-w-7 -rotate-4 rounded-md border-2 border-(--site-ink) bg-[#d5bbff] px-1.5 py-0.5 text-center text-sm font-black text-[#261636] shadow-[1px_1px_0_var(--site-ink)]">
          {count}{more && "+"}
        </span>
      )}
      <span className="h-1.5 flex-1 -skew-x-25 border-y-2 border-foreground/20" aria-hidden="true" />
      {children}
    </div>
  );
}

export function EmptyCollection({ title, detail, art, children }: {
  title: string;
  detail: string;
  art: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="creation-panel creation-screen flex min-h-81 flex-col items-center justify-center rounded-2xl px-5 py-7 text-center">
      {art}
      <h3 className="mt-3 text-xl font-extrabold tracking-tight">{title}</h3>
      <p className="mt-1 mb-5 max-w-[36ch] text-sm leading-5 text-balance text-muted-foreground">{detail}</p>
      {children}
    </div>
  );
}
